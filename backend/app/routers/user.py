"""User-accessible protected endpoints."""

from fastapi import APIRouter, Depends

from ..dependencies import require_roles
from ..models import User
from ..schemas import UserOut

router = APIRouter(prefix="/api/user", tags=["User"])


@router.get("/profile", response_model=UserOut)
def get_user_profile(
    current_user: User = Depends(require_roles("user", "admin")),
) -> UserOut:
    """Return the authenticated user's profile and current authoritative role."""
    return UserOut.model_validate(current_user)
