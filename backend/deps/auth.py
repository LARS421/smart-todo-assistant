
import hashlib
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from database.connection import get_db
from models.auth_session import AuthSession
from models.user import User

# 自动从 Authorization: Bearer <token> 中提取 token
bearer_scheme = HTTPBearer(auto_error=False)


def hash_token(token: str) -> str:
    """对 token 做 SHA-256 哈希，数据库只存哈希，不存明文"""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _naive_utc_now() -> datetime:
    """返回无时区信息的 UTC 时间，与 SQLite 存储保持一致"""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_bearer_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str:
    """仅提取原始 token 字符串（登出时删除对应会话用）"""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="未登录或登录已过期",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.credentials


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """从请求头解析当前登录用户；缺失/无效/过期一律 401"""
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="未登录或登录已过期",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None:
        raise unauthorized

    session = db.query(AuthSession).filter(
        AuthSession.token_hash == hash_token(credentials.credentials),
        AuthSession.expires_at > _naive_utc_now(),
    ).first()

    if session is None:
        raise unauthorized

    user = db.query(User).filter(User.id == session.user_id).first()
    if user is None:
        raise unauthorized

    # 被管理员禁用的账号：立即失去访问权限
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="账号已被禁用，请联系管理员",
        )

    return user


def get_current_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """要求当前用户是管理员，否则 403"""
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="需要管理员权限",
        )
    return current_user
