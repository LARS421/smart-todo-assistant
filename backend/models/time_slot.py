
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base


class TimeSlot(Base):
    """用户可用时间段表"""

    __tablename__ = "time_slots"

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

    # 空闲时间开始
    start_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False
    )

    # 空闲时间结束
    end_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False
    )
