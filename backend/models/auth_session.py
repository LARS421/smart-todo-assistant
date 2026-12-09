from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import utc_now_naive


class AuthSession(Base):
    """登录会话表（只保存 token 的 SHA-256 哈希，不存明文）"""

    __tablename__ = "auth_sessions"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 所属用户
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    # token 的 SHA-256 哈希（64 位十六进制）
    token_hash: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        nullable=False
    )

    # 创建时间（UTC，无 tzinfo；仅用于会话内部）
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=utc_now_naive,
        nullable=False
    )

    # 过期时间（UTC，无 tzinfo）
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False
    )
