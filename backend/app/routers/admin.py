"""Admin-only protected endpoints for user management and audit logs."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from ..audit import record_audit_log
from ..database import get_db
from ..dependencies import require_roles
from ..models import AuditLog, User
from ..schemas import AuditLogOut, RoleUpdateRequest, UserOut

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/users", response_model=list[UserOut])
def list_all_users(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[UserOut]:
    """List registered users for administrative oversight."""
    users = db.query(User).order_by(User.id.asc()).offset(offset).limit(limit).all()
    return [UserOut.model_validate(u) for u in users]


@router.patch("/users/{user_id}/role", response_model=UserOut)
def update_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    request: Request,
    current_admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserOut:
    """Promote or demote a user's RBAC role."""
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target user not found.",
        )

    if target.id == current_admin.id and payload.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot demote their own active account.",
        )

    previous_role = target.role
    if previous_role == payload.role:
        return UserOut.model_validate(target)

    target.role = payload.role
    record_audit_log(
        db,
        action="ROLE_CHANGED",
        actor_id=current_admin.id,
        actor_username=current_admin.username,
        target_user_id=target.id,
        target_username=target.username,
        details=f"Role updated from '{previous_role}' to '{payload.role}'",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(target)
    return UserOut.model_validate(target)


@router.get("/audit-logs", response_model=list[AuditLogOut])
def get_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[AuditLogOut]:
    """Return recent security and RBAC audit log entries."""
    logs = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
        .all()
    )
    return [AuditLogOut.model_validate(entry) for entry in logs]
