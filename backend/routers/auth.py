import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_bearer_token, get_current_user, hash_token
from models.auth_session import AuthSession
from models.user import User
from schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["认证"])

# 会话有效期（天），可按需调整
TOKEN_TTL_DAYS = 7

# bcrypt 成本因子
BCRYPT_ROUNDS = 12


def _naive_utc_now() -> datetime:
    """无时区 UTC，与 SQLite 存储保持一致"""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(
        password.encode("utf-8"),
        bcrypt.gensalt(rounds=BCRYPT_ROUNDS),
    ).decode("utf-8")


def _check_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(
            password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except ValueError:
        return False


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    # 应用层友好提示；安全边界依赖数据库唯一约束
    existing = db.query(User).filter(
        (User.username == data.username) | (User.email == data.email)
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="用户名或邮箱已被注册")

    user = User(
        username=data.username,
        email=data.email,
        password_hash=_hash_password(data.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="用户名或邮箱已被注册")
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == data.username).first()
    if user is None or not _check_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    token = secrets.token_urlsafe(32)
    expires_at = _naive_utc_now() + timedelta(days=TOKEN_TTL_DAYS)

    db.add(AuthSession(
        user_id=user.id,
        token_hash=hash_token(token),
        expires_at=expires_at,
    ))
    db.commit()

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=TOKEN_TTL_DAYS * 24 * 3600,
        user=UserOut.model_validate(user),
    )


@router.post("/logout")
def logout(
    raw_token: str = Depends(get_bearer_token),
    db: Session = Depends(get_db),
):
    # 服务端删除该 token 对应的会话，实现真正失效
    db.query(AuthSession).filter(
        AuthSession.token_hash == hash_token(raw_token)
    ).delete()
    db.commit()
    return {"message": "已退出登录"}


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user
