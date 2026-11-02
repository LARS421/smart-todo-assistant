from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TaskBase(BaseModel):
    """任务基础数据模型"""

    title: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="任务标题"
    )

    description: str | None = Field(
        default=None,
        description="任务描述"
    )

    priority: str = Field(
        default="medium",
        description="任务优先级：low、medium、high"
    )

    due_date: datetime | None = Field(
        default=None,
        description="任务截止时间"
    )

    category_id: int | None = Field(
        default=None,
        description="任务分类 ID"
    )


class TaskCreate(TaskBase):
    """创建任务时使用的数据模型"""

    user_id: int = Field(
        ...,
        description="所属用户 ID"
    )


class TaskUpdate(BaseModel):
    """更新任务时使用的数据模型"""

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=200
    )

    description: str | None = None

    priority: str | None = None

    status: str | None = None

    due_date: datetime | None = None

    category_id: int | None = None


class TaskResponse(TaskBase):
    """返回任务信息时使用的数据模型"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    status: str
    created_at: datetime
    updated_at: datetime