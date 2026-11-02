
from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base


class TaskCategory(Base):
    """任务分类表"""

    __tablename__ = "task_categories"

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

    # 分类名称
    name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    # 分类颜色
    color: Mapped[str] = mapped_column(
        String(20),
        default="#409EFF"
    )
