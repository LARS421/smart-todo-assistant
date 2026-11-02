
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ScheduleBase(BaseModel):
    """日程基础数据"""

    task_id: int = Field(..., description="关联的任务 ID")

    start_time: datetime = Field(
        ...,
        description="日程开始时间"
    )

    end_time: datetime = Field(
        ...,
        description="日程结束时间"
    )

    @model_validator(mode="after")
    def check_time(self):
        if self.start_time >= self.end_time:
            raise ValueError("日程结束时间必须晚于开始时间")
        return self


class ScheduleCreate(ScheduleBase):
    """创建日程时的数据"""
    pass


class ScheduleUpdate(BaseModel):
    """修改日程时的数据"""

    task_id: int | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    status: str | None = None


class ScheduleResponse(ScheduleBase):
    """返回给前端的日程数据"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    created_at: datetime


class AutoScheduleRequest(BaseModel):
    """自动排程请求"""

    user_id: int
    duration_minutes: int = Field(
        default=60,
        ge=15,
        le=480,
        description="每个任务的预计安排时长，单位分钟"
    )


class AutoScheduleResponse(BaseModel):
    """自动排程结果"""

    message: str
    created_count: int
    schedules: list[ScheduleResponse]
