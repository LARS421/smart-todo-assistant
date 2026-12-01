from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from utils.time_utils import normalize_beijing_time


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

    @model_validator(mode="after")
    def normalize_due_date(self):
        """将截止时间统一转换为北京时间"""

        if self.due_date is not None:
            self.due_date = normalize_beijing_time(self.due_date)

        return self


class TaskCreate(TaskBase):
    """创建任务时使用的数据模型（所属用户由登录态注入，无需客户端传入）"""
    pass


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

    @model_validator(mode="after")
    def normalize_due_date(self):
        """更新截止时间时统一转换为北京时间"""

        if self.due_date is not None:
            self.due_date = normalize_beijing_time(self.due_date)

        return self


class TaskResponse(TaskBase):
    """返回任务信息时使用的数据模型"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    status: str
    created_at: datetime
    updated_at: datetime
class TaskParseRequest(BaseModel):
    """自然语言任务解析请求"""

    text: str = Field(
        ...,
        min_length=1,
        max_length=500,
        description="用户输入的自然语言任务"
    )


class TaskParseResponse(BaseModel):
    """自然语言任务解析结果"""

    title: str = Field(
        ...,
        description="识别出的任务标题"
    )

    priority: str = Field(
        default="medium",
        description="任务优先级：low、medium、high"
    )

    due_date: datetime | None = Field(
        default=None,
        description="识别出的截止时间，统一使用北京时间"
    )