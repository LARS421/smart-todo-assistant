
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base


class Reminder(Base):
    """任务提醒设置表"""

    __tablename__ = "reminders"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 对应的待办任务
    task_id: Mapped[int] = mapped_column(
        ForeignKey("tasks.id"),
        nullable=False
    )

    # 提醒时间
    remind_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    # 提醒方式：system、email
    reminder_type: Mapped[str] = mapped_column(
        String(20),
        default="system",
        nullable=False
    )

    # 提醒状态：pending、sent、cancelled
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False
    )

    # 该任务是否已经发过逾期提醒（避免重复刷）
    overdue_reminded: Mapped[bool] = mapped_column(
    default=False,
    nullable=False
)


    # 创建时间
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
