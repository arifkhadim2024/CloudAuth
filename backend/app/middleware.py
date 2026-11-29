"""Role-based access control (RBAC) HTTP middleware."""

from collections.abc import Awaitable, Callable
import jwt
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from .audit import record_audit_log
from .database import SessionLocal
from .models import User
from .security import decode_access_token

PROTECTED_ROLE_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("/api/admin", ("admin",)),
    ("/api/user", ("user", "admin")),
)


class RoleBasedAccessMiddleware(BaseHTTPMiddleware):
    """Enforce JWT authentication and role checks on protected API prefixes.

    Role state is queried directly from PostgreSQL on each request so role changes
    (promotions/demotions) take effect immediately without stale JWT claims.
    """

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        required_roles = self._get_required_roles(path)
        if required_roles is None:
            return await call_next(request)

        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return JSONResponse(
                status_code=401,
                content={"detail": "Missing or invalid Authorization header."},
                headers={"WWW-Authenticate": "Bearer"},
            )

        token = auth_header.removeprefix("Bearer ").strip()
        if not token:
            return JSONResponse(
                status_code=401,
                content={"detail": "Missing or invalid Authorization header."},
                headers={"WWW-Authenticate": "Bearer"},
            )

        try:
            payload = decode_access_token(token)
            sub = payload["sub"]
            if isinstance(sub, bool):
                raise ValueError("Invalid subject claim")
            user_id = int(sub)
        except (jwt.PyJWTError, KeyError, ValueError, TypeError):
            return JSONResponse(
                status_code=401,
                content={"detail": "Invalid or expired access token."},
                headers={"WWW-Authenticate": "Bearer"},
            )

        db = SessionLocal()
        try:
            user = db.get(User, user_id)
            if user is None:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Authenticated user no longer exists."},
                    headers={"WWW-Authenticate": "Bearer"},
                )

            if user.role not in required_roles:
                record_audit_log(
                    db,
                    action="ACCESS_DENIED",
                    actor_id=user.id,
                    actor_username=user.username,
                    details=f"Denied {request.method} {path} for role '{user.role}'",
                    request=request,
                )
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Access denied: insufficient role permissions."},
                )

            request.state.user_id = user.id
            request.state.user_role = user.role
        finally:
            db.close()

        return await call_next(request)

    @staticmethod
    def _get_required_roles(path: str) -> tuple[str, ...] | None:
        for prefix, roles in PROTECTED_ROLE_RULES:
            if path == prefix or path.startswith(f"{prefix}/"):
                return roles
        return None
