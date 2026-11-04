from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field
from utils.time_utils import normalize_beijing_time


class ReminderCreate(BaseModel):
    task_id: int = Field(..., description="任务 ID")
    remind_at: datetime = Field(..., description="提醒时间")
    reminder_type: str = Field(default="system", description="system / email")

    # 复用 task 的时区归一化
    @property
    def normalized_remind_at(self) -> datetime:
        return normalize_beijing_time(self.remind_at)


class ReminderUpdate(BaseModel):
    remind_at: datetime | None = None
    status: str | None = None  # pending / sent / cancelled


class ReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    remind_at: datetime
    reminder_type: str
    status: str
    overdue_reminded: bool
    created_at: datetime
