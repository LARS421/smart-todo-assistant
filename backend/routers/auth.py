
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
    ChangePasswordRequest,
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
    """无时区 UTC，与数据库存储保持一致"""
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


def _issue_token(db: Session, user: User) -> TokenResponse:
    """签发 token（数据库里只存 SHA-256 摘要）"""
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


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    """注册普通账号；仅空库的第一个账号作为初始化管理员。"""
    # 应用层友好提示；安全边界依赖数据库唯一约束
    existing = db.query(User).filter(
        (User.username == data.username) | (User.email == data.email)
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="用户名或邮箱已被注册")

    # 兜底：库里一个人都没有时，第一个注册的人必定是管理员
    is_first_user = db.query(User).count() == 0

    user = User(
        username=data.username,
        email=data.email,
        password_hash=_hash_password(data.password),
        # 管理员身份不允许由客户端决定；只允许空库的第一个账号作为初始化管理员。
        is_admin=is_first_user,
        is_active=True,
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
    """普通用户登录入口：管理员账号请走管理员入口"""
    user = db.query(User).filter(User.username == data.username).first()
    if user is None or not _check_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="账号已被禁用，请联系管理员")

    if user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="该账号是管理员，请切换到「管理员登录」入口",
        )

    return _issue_token(db, user)


@router.post("/login/admin", response_model=TokenResponse)
def login_admin(data: LoginRequest, db: Session = Depends(get_db)):
    """管理员登录入口：只允许管理员账号"""
    user = db.query(User).filter(User.username == data.username).first()
    if user is None or not _check_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="管理员账号或密码错误")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="账号已被禁用")

    if not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="该账号不是管理员，请切换到「用户登录」入口",
        )

    return _issue_token(db, user)


@router.post("/change-password")
def change_password(
    data: ChangePasswordRequest,
    raw_token: str = Depends(get_bearer_token),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """登录用户自助修改密码；改完后其他设备上的登录会失效，当前设备保持登录"""
    if not _check_password(data.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="当前密码不正确")

    if data.current_password == data.new_password:
        raise HTTPException(status_code=400, detail="新密码不能与当前密码相同")

    current_user.password_hash = _hash_password(data.new_password)

    # 只保留当前这次登录，其他会话全部失效
    db.query(AuthSession).filter(
        AuthSession.user_id == current_user.id,
        AuthSession.token_hash != hash_token(raw_token),
    ).delete(synchronize_session=False)

    db.commit()

    return {"message": "密码修改成功"}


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
