"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserRegisterRequest(BaseModel):
    """Payload for registering a new user account."""

    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        """Ensure password fits within bcrypt's 72-byte UTF-8 input limit."""
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 bytes.")
        return value


class UserLoginRequest(BaseModel):
    """Payload for authenticating with username or email and password."""

    identifier: str = Field(..., min_length=1, description="Username or email address")
    password: str = Field(..., min_length=1)


class UserOut(BaseModel):
    """Public user representation (never exposes hashed_password)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr
    role: Literal["user", "admin"]
    created_at: datetime


class AuthTokenResponse(BaseModel):
    """JWT access token response paired with the authenticated user."""

    access_token: str
    token_type: str = "bearer"
    user: UserOut


class RoleUpdateRequest(BaseModel):
    """Admin request payload to update a user's role."""

    role: Literal["user", "admin"]


class AuditLogOut(BaseModel):
    """Serialized audit log entry for administrative inspection."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: int | None
    actor_username: str | None
    action: str
    target_user_id: int | None
    target_username: str | None
    details: str | None
    ip_address: str | None
    created_at: datetime
