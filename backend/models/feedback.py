
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base
from utils.time_utils import beijing_now_naive


class Feedback(Base):
    """用户使用反馈表"""

    __tablename__ = "feedbacks"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    # 提交人
    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    # 用户名快照，方便管理员列表展示（用户改名也不影响历史记录）
    username: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    # 反馈内容
    content: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    # 处理状态：pending=待处理，done=已处理
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="pending"
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        default=beijing_now_naive,
        nullable=False
    )
