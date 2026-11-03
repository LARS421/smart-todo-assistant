
from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

from utils.time_utils import normalize_beijing_time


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
        # 统一转换为北京时间
        self.start_time = normalize_beijing_time(self.start_time)
        self.end_time = normalize_beijing_time(self.end_time)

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

    @model_validator(mode="after")
    def normalize_times(self):
        # 只转换本次提交的非空时间
        if self.start_time is not None:
            self.start_time = normalize_beijing_time(self.start_time)

        if self.end_time is not None:
            self.end_time = normalize_beijing_time(self.end_time)

        # 只有两个时间都提供时，才在这里进行完整比较
        if (
            self.start_time is not None
            and self.end_time is not None
            and self.start_time >= self.end_time
        ):
            raise ValueError("日程结束时间必须晚于开始时间")

        return self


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
