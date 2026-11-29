"""Shared audit logging helper."""

from fastapi import Request
from sqlalchemy.orm import Session

from .models import AuditLog


def extract_client_ip(request: Request | None) -> str | None:
    """Extract client IP address from the request if available."""
    if request is None:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        ip = forwarded.split(",")[0].strip()
        return ip[:64] if ip else None
    return request.client.host[:64] if request.client else None


def record_audit_log(
    db: Session,
    *,
    action: str,
    actor_id: int | None = None,
    actor_username: str | None = None,
    target_user_id: int | None = None,
    target_username: str | None = None,
    details: str | None = None,
    request: Request | None = None,
    commit: bool = True,
) -> AuditLog:
    """Persist an audit log record in PostgreSQL."""
    entry = AuditLog(
        actor_id=actor_id,
        actor_username=actor_username,
        action=action,
        target_user_id=target_user_id,
        target_username=target_username,
        details=details,
        ip_address=extract_client_ip(request),
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)
    return entry
