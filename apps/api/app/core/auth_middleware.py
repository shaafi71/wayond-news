"""
Auth middleware — validates JWT Bearer token on every /api/ request.
Unprotected paths (login, refresh, logout, health) are explicitly whitelisted.
"""
import logging
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.security import decode_token

logger = logging.getLogger(__name__)

# Exact paths that never require a token
UNPROTECTED_PATHS = {
    "/health",
    "/api/auth/login",
    "/api/auth/refresh",
    "/api/auth/logout",
    "/docs",
    "/openapi.json",
    "/redoc",
}

# Path prefixes that never require a token (static files etc.)
UNPROTECTED_PREFIXES = (
    "/storage/",
)


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path

        # Always allow non-API and whitelisted paths
        if (
            path in UNPROTECTED_PATHS
            or not path.startswith("/api/")
            or path.startswith(UNPROTECTED_PREFIXES)
        ):
            return await call_next(request)

        # Validate Bearer token
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return JSONResponse(
                {"detail": "Not authenticated"},
                status_code=401,
            )

        token = auth_header[7:]
        payload = decode_token(token)

        if not payload:
            return JSONResponse(
                {"detail": "Token expired or invalid — please log in again"},
                status_code=401,
            )

        if payload.get("type") != "access":
            return JSONResponse(
                {"detail": "Invalid token type"},
                status_code=401,
            )

        # Attach user info to request state for use in route handlers
        request.state.user_id  = payload.get("sub", "")
        request.state.username = payload.get("username", "")

        return await call_next(request)
