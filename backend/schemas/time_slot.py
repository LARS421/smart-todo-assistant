
from datetime import datetime

from pydantic import BaseModel, ConfigDict, model_validator

from utils.time_utils import normalize_beijing_time


class TimeSlotBase(BaseModel):
    """空闲时间基础数据"""

    start_time: datetime
    end_time: datetime

    @model_validator(mode="after")
    def check_time(self):
        # 统一转换为北京时间
        self.start_time = normalize_beijing_time(self.start_time)
        self.end_time = normalize_beijing_time(self.end_time)

        if self.start_time >= self.end_time:
            raise ValueError("空闲时间结束时间必须晚于开始时间")

        return self


class TimeSlotCreate(TimeSlotBase):
    """创建空闲时间时的数据"""
    pass


class TimeSlotUpdate(BaseModel):
    """修改空闲时间时的数据"""

    start_time: datetime | None = None
    end_time: datetime | None = None

    @model_validator(mode="after")
    def normalize_times(self):
        # 统一转换为北京时间
        if self.start_time is not None:
            self.start_time = normalize_beijing_time(self.start_time)

        if self.end_time is not None:
            self.end_time = normalize_beijing_time(self.end_time)

        # 两个时间都提供时，检查时间顺序
        if (
            self.start_time is not None
            and self.end_time is not None
            and self.start_time >= self.end_time
        ):
            raise ValueError("空闲时间结束时间必须晚于开始时间")

        return self


class TimeSlotResponse(TimeSlotBase):
    """返回给前端的空闲时间数据"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
