
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import beijing_now_naive


class Schedule(Base):
    """日程安排表"""

    __tablename__ = "schedules"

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

    # 日程开始时间
    start_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False
    )

    # 日程结束时间
    end_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False
    )

    # 日程状态：scheduled、completed、cancelled
    status: Mapped[str] = mapped_column(
        String(20),
        default="scheduled",
        nullable=False
    )

    # 创建时间（北京时间，无 tzinfo）
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=beijing_now_naive,
        nullable=False
    )
