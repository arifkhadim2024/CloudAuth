"""FastAPI application entry point."""

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import EmailStr, TypeAdapter
from sqlalchemy import func, or_

from .audit import record_audit_log
from .config import settings
from .database import Base, SessionLocal, engine
from .middleware import RoleBasedAccessMiddleware
from .models import User
from .routers import admin, auth, user
from .security import hash_password

FRONTEND_DIST_DIR = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def _seed_bootstrap_admin() -> None:
    """Create an initial admin account if BOOTSTRAP_ADMIN_* env vars are configured."""
    username = (settings.bootstrap_admin_username or "").strip()
    email = (settings.bootstrap_admin_email or "").strip().lower()
    password = settings.bootstrap_admin_password or ""
    if not (username and email and password):
        return

    email = TypeAdapter(EmailStr).validate_python(email)

    db = SessionLocal()
    try:
        existing = (
            db.query(User)
            .filter(or_(func.lower(User.username) == username.lower(), func.lower(User.email) == email))
            .first()
        )
        if existing is not None:
            return

        admin_user = User(
            username=username,
            email=email,
            hashed_password=hash_password(password),
            role="admin",
        )
        db.add(admin_user)
        db.flush()
        record_audit_log(
            db,
            action="USER_REGISTERED",
            actor_id=admin_user.id,
            actor_username=admin_user.username,
            target_user_id=admin_user.id,
            target_username=admin_user.username,
            details="Bootstrapped initial admin account",
            commit=False,
        )
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure database tables exist and optional bootstrap admin is seeded on startup."""
    Base.metadata.create_all(bind=engine)
    _seed_bootstrap_admin()
    yield


app = FastAPI(
    title="Cloud Auth & RBAC API",
    version="1.0.0",
    lifespan=lifespan,
)

# Register RBAC middleware before CORS so CORSMiddleware wraps all responses (including 401/403).
app.add_middleware(RoleBasedAccessMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(user.router)
app.include_router(admin.router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Simple health probe endpoint."""
    return {"status": "ok"}


if FRONTEND_DIST_DIR.is_dir():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    dist_root = FRONTEND_DIST_DIR.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend_spa(full_path: str) -> FileResponse:
        """Serve built React SPA static assets and index.html fallback."""
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")

        if full_path:
            candidate = (dist_root / full_path).resolve()
            if candidate.is_relative_to(dist_root) and candidate.is_file():
                return FileResponse(candidate)

        return FileResponse(dist_root / "index.html")
