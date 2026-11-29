"""Integration tests for FastAPI authentication and RBAC middleware."""

import os
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_DB_PATH = ROOT_DIR / "cloud_auth_rbac_test.db"

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    f"sqlite:///{TEST_DB_PATH}",
)
os.environ.setdefault(
    "JWT_SECRET_KEY",
    "test-secret-key-for-cloud-auth-rbac-pytest-suite-1234567890",
)

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import AuditLog, User


@pytest.fixture(scope="module", autouse=True)
def setup_test_database():
    """Create schema before tests and tear down afterwards."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


@pytest.fixture(autouse=True)
def clean_tables():
    """Reset rows between tests so each test is isolated."""
    db = SessionLocal()
    try:
        db.query(AuditLog).delete()
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


client = TestClient(app)


def test_register_login_and_bcrypt_hashing():
    reg_res = client.post(
        "/api/auth/register",
        json={
            "username": "alice_user",
            "email": "alice@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert reg_data["user"]["username"] == "alice_user"
    assert reg_data["user"]["role"] == "user"
    assert "hashed_password" not in reg_data["user"]
    assert reg_data["access_token"]

    # Verify bcrypt hash in PostgreSQL is not plaintext
    db = SessionLocal()
    try:
        db_user = db.query(User).filter(User.username == "alice_user").first()
        assert db_user is not None
        assert db_user.hashed_password.startswith("$2b$")
        assert db_user.hashed_password != "StrongPassword123!"
    finally:
        db.close()

    # Login with email or username
    login_res = client.post(
        "/api/auth/login",
        json={"identifier": "alice@example.com", "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["username"] == "alice_user"

    # Bad password rejected
    bad_res = client.post(
        "/api/auth/login",
        json={"identifier": "alice_user", "password": "WrongPassword!"},
    )
    assert bad_res.status_code == 401


def test_rbac_middleware_blocks_regular_user_and_allows_promoted_admin():
    # Unauthenticated access is blocked
    assert client.get("/api/user/profile").status_code == 401
    assert client.get("/api/admin/users").status_code == 401
    assert client.get("/api/admin/audit-logs").status_code == 401

    # Register regular user
    reg = client.post(
        "/api/auth/register",
        json={
            "username": "bob_user",
            "email": "bob@example.com",
            "password": "StrongPassword123!",
        },
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Regular user can access /api/user/profile
    profile_res = client.get("/api/user/profile", headers=headers)
    assert profile_res.status_code == 200
    assert profile_res.json()["role"] == "user"

    # Regular user is denied /api/admin/*
    assert client.get("/api/admin/users", headers=headers).status_code == 403
    assert client.get("/api/admin/audit-logs", headers=headers).status_code == 403

    # Promote user to admin in PostgreSQL
    db = SessionLocal()
    try:
        bob = db.query(User).filter(User.username == "bob_user").first()
        assert bob is not None
        bob.role = "admin"
        db.commit()
    finally:
        db.close()

    # Register a second regular user so admin can change their role
    reg2 = client.post(
        "/api/auth/register",
        json={
            "username": "carol_user",
            "email": "carol@example.com",
            "password": "StrongPassword123!",
        },
    )
    carol_id = reg2.json()["user"]["id"]

    # Promoted admin immediately unlocks /api/admin/*
    users_res = client.get("/api/admin/users", headers=headers)
    assert users_res.status_code == 200
    assert len(users_res.json()) == 2

    # Admin promotes Carol via PATCH /api/admin/users/{id}/role
    patch_res = client.patch(
        f"/api/admin/users/{carol_id}/role",
        headers=headers,
        json={"role": "admin"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["role"] == "admin"

    # Admin can inspect audit logs including ACCESS_DENIED and ROLE_CHANGED
    logs_res = client.get("/api/admin/audit-logs", headers=headers)
    assert logs_res.status_code == 200
    actions = {entry["action"] for entry in logs_res.json()}
    assert {"USER_REGISTERED", "ACCESS_DENIED", "ROLE_CHANGED"}.issubset(actions)


def test_security_edge_cases_and_validation():
    import jwt
    from app.config import settings

    # Passwords exceeding bcrypt's 72-byte limit are cleanly rejected without 500s
    long_pw_reg = client.post(
        "/api/auth/register",
        json={
            "username": "long_pw_user",
            "email": "longpw@example.com",
            "password": "A" * 73,
        },
    )
    assert long_pw_reg.status_code == 422

    # Register valid user with oversized X-Forwarded-For header (must truncate cleanly)
    reg = client.post(
        "/api/auth/register",
        headers={"X-Forwarded-For": "198.51.100.1." + "x" * 100},
        json={
            "username": "Dave_User",
            "email": "dave@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    dave_id = reg.json()["user"]["id"]

    # Case-insensitive duplicate username is rejected with 409
    dup_reg = client.post(
        "/api/auth/register",
        json={
            "username": "dave_user",
            "email": "dave2@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert dup_reg.status_code == 409

    # Login with >72-byte password returns 401 rather than 500
    long_pw_login = client.post(
        "/api/auth/login",
        json={"identifier": "dave_user", "password": "A" * 100},
    )
    assert long_pw_login.status_code == 401

    # Malformed JWT sub (non-numeric / boolean / null) returns 401 rather than 500
    bad_token = jwt.encode(
        {"sub": None, "username": "dave_user", "role": "user"},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    bad_res = client.get("/api/user/profile", headers={"Authorization": f"Bearer {bad_token}"})
    assert bad_res.status_code == 401
    assert bad_res.headers.get("www-authenticate") == "Bearer"

    # Admin cannot self-demote
    db = SessionLocal()
    try:
        dave = db.get(User, dave_id)
        assert dave is not None
        dave.role = "admin"
        db.commit()
    finally:
        db.close()

    self_demote = client.patch(
        f"/api/admin/users/{dave_id}/role",
        headers={"Authorization": f"Bearer {reg.json()['access_token']}"},
        json={"role": "user"},
    )
    assert self_demote.status_code == 400
