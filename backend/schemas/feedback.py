
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class FeedbackCreate(BaseModel):
    """提交反馈"""

    content: str = Field(
        ...,
        min_length=1,
        max_length=1000,
        description="反馈内容"
    )

    @field_validator("content")
    @classmethod
    def strip_content(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("反馈内容不能为空")
        return v


class FeedbackOut(BaseModel):
    """反馈列表项"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    username: str
    content: str
    status: str
    created_at: datetime


class UpdateFeedbackStatusRequest(BaseModel):
    """标记反馈处理状态"""

    status: Literal["pending", "done"] = Field(
        ...,
        description="pending=待处理，done=已处理"
    )
