
from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func
)
from sqlalchemy.orm import Mapped, mapped_column

from database.connection import Base


class Task(Base):
    """待办任务表"""

    __tablename__ = "tasks"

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

    # 所属分类，可以为空
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("task_categories.id"),
        nullable=True
    )

    # 任务标题
    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False
    )

    # 任务描述
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    # 优先级：low、medium、high
    priority: Mapped[str] = mapped_column(
        String(20),
        default="medium",
        nullable=False
    )

    # 任务状态：pending、in_progress、completed
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False
    )

    # 截止时间
    due_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    # 创建时间
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # 更新时间
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )
