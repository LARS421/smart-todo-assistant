
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import beijing_now_naive


class User(Base):
    """用户信息表"""

    __tablename__ = "users"

    # 用户ID，主键
    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 用户名
    username: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
        index=True
    )

    # 邮箱
    email: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    # 密码哈希值（不存储明文密码）
    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    # 是否管理员：可进入管理员界面管理其他用户
    is_admin: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )

    # 账号是否启用：False 表示被管理员禁用，无法登录
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    # 创建时间（北京时间，无 tzinfo）
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=beijing_now_naive,
        nullable=False
    )
