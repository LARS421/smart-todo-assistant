
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import beijing_now_naive


class FeedbackReply(Base):
    """管理员对某条反馈的回复（一条反馈对应一条回复，可覆盖更新）"""

    __tablename__ = "feedback_replies"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 对应的反馈
    feedback_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("feedbacks.id"),
        nullable=False,
        unique=True,
        index=True
    )

    # 回复的管理员
    admin_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    # 管理员用户名快照
    admin_name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=beijing_now_naive,
        nullable=False
    )
