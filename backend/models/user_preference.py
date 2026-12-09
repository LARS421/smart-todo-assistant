
from datetime import datetime, time

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Time
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import beijing_now_naive


class UserPreference(Base):
    """用户偏好设置表"""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 所属用户，一个用户对应一份偏好设置
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        unique=True,
        nullable=False
    )

    # 每日工作开始时间
    work_start_time: Mapped[time] = mapped_column(
        Time,
        default=time(9, 0),
        nullable=False
    )

    # 每日工作结束时间
    work_end_time: Mapped[time] = mapped_column(
        Time,
        default=time(18, 0),
        nullable=False
    )

    # 每次专注时长（分钟）
    focus_duration: Mapped[int] = mapped_column(
        Integer,
        default=60,
        nullable=False
    )

    # 休息时长（分钟）
    break_duration: Mapped[int] = mapped_column(
        Integer,
        default=10,
        nullable=False
    )

    # 是否启用提醒
    reminder_enabled: Mapped[bool] = mapped_column(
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

    # 更新时间（北京时间，无 tzinfo）
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=beijing_now_naive,
        onupdate=beijing_now_naive,
        nullable=False
    )
