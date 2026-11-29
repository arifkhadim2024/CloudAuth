"""Authentication endpoints for user registration and login."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..audit import record_audit_log
from ..database import get_db
from ..models import User
from ..schemas import AuthTokenResponse, UserLoginRequest, UserOut, UserRegisterRequest
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    payload: UserRegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Register a new standard user ('user' role) with bcrypt password hashing."""
    normalized_username = payload.username.strip()
    normalized_email = payload.email.strip().lower()

    existing = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.username) == normalized_username.lower(),
                func.lower(User.email) == normalized_email,
            )
        )
        .first()
    )
    if existing is not None:
        if existing.username.lower() == normalized_username.lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Username is already taken.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered.",
        )

    user = User(
        username=normalized_username,
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        role="user",
    )
    try:
        db.add(user)
        db.flush()
        record_audit_log(
            db,
            action="USER_REGISTERED",
            actor_id=user.id,
            actor_username=user.username,
            target_user_id=user.id,
            target_username=user.username,
            details=f"Registered account with role '{user.role}'",
            request=request,
            commit=False,
        )
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email is already registered.",
        ) from exc

    token = create_access_token(user_id=user.id, username=user.username, role=user.role)
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthTokenResponse)
def login_user(
    payload: UserLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate an existing user by username or email and issue a JWT access token."""
    identifier = payload.identifier.strip()
    user = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.username) == identifier.lower(),
                func.lower(User.email) == identifier.lower(),
            )
        )
        .first()
    )

    if user is None or not verify_password(payload.password, user.hashed_password):
        record_audit_log(
            db,
            action="LOGIN_FAILED",
            actor_id=user.id if user else None,
            actor_username=user.username if user else identifier[:50],
            details="Invalid credentials provided",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    record_audit_log(
        db,
        action="USER_LOGIN",
        actor_id=user.id,
        actor_username=user.username,
        target_user_id=user.id,
        target_username=user.username,
        details=f"Signed in with role '{user.role}'",
        request=request,
    )

    token = create_access_token(user_id=user.id, username=user.username, role=user.role)
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))
