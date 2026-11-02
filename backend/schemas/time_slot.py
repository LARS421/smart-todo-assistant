
from datetime import datetime

from pydantic import BaseModel, ConfigDict, model_validator


class TimeSlotBase(BaseModel):
    start_time: datetime
    end_time: datetime

    @model_validator(mode="after")
    def check_time(self):
        if self.start_time >= self.end_time:
            raise ValueError("空闲时间结束时间必须晚于开始时间")
        return self


class TimeSlotCreate(TimeSlotBase):
    pass


class TimeSlotUpdate(BaseModel):
    start_time: datetime | None = None
    end_time: datetime | None = None


class TimeSlotResponse(TimeSlotBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
