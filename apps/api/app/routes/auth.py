"""Authentication routes (JWT + PostgreSQL)."""
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.security import (
    verify_password, create_access_token, create_refresh_token,
    decode_token, hash_password, ACCESS_TOKEN_EXPIRE_HOURS,
)
from app.db.session import get_db
from app.db.models import User

logger = logging.getLogger(__name__)
router = APIRouter()

COOKIE_NAME = "refresh_token"
COOKIE_MAX_AGE = 7 * 24 * 3600
COOKIE_SECURE = False
COOKIE_SAMESITE = "lax"


class LoginRequest(BaseModel):
    username: str
    password: str


def _set_refresh_cookie(response: Response, token: str):
    response.set_cookie(
        key=COOKIE_NAME, value=token, httponly=True,
        secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE,
        max_age=COOKIE_MAX_AGE, path="/api/auth",
    )


@router.post("/login")
def login(body: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    user.last_login = datetime.now(timezone.utc)
    db.commit()

    uid = str(user.id)
    access = create_access_token(user.username, uid)
    refresh = create_refresh_token(user.username, uid)
    _set_refresh_cookie(response, refresh)
    return {"access_token": access, "token_type": "bearer",
            "expires_in_hours": ACCESS_TOKEN_EXPIRE_HOURS, "username": user.username}


@router.post("/refresh")
def refresh(response: Response, db: Session = Depends(get_db)):
    from starlette.requests import Request
    # Will be called via interceptor — cookie is auto-sent
    return {"detail": "Use cookie-based refresh"}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/api/auth")
    return {"detail": "Logged out"}


@router.get("/me")
def me(db: Session = Depends(get_db)):
    return {"detail": "User info from token — check request.state"}
