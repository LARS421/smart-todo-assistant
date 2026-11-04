
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base


class Notification(Base):
    """系统通知记录表"""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 所属用户
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False
    )

    # 对应的提醒，可为空
    reminder_id: Mapped[int | None] = mapped_column(
        ForeignKey("reminders.id"),
        nullable=True
    )

    # 通知内容
    content: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    # 发送状态：pending、sent、failed
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False
    )

    # 发送时间
    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    # 用户是否已读（区别于 status 的"发送状态"）
    is_read: Mapped[bool] = mapped_column(
    default=False,
    nullable=False
)

    # 通知类型：due_soon（到期）、overdue（逾期）、system（系统）
    notification_type: Mapped[str] = mapped_column(
    String(20),
    default="system",
    nullable=False
)

    # 创建时间
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
