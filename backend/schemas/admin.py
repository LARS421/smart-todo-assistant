
from datetime import datetime

from pydantic import BaseModel, Field


class AdminUserOut(BaseModel):
    """管理员看到的用户信息（含数据量统计）"""

    id: int
    username: str
    email: str
    is_admin: bool
    is_active: bool
    created_at: datetime

    task_count: int = 0
    schedule_count: int = 0
    time_slot_count: int = 0
    notification_count: int = 0


class UpdateStatusRequest(BaseModel):
    """启用/禁用账号"""

    is_active: bool


class ResetPasswordRequest(BaseModel):
    """管理员重置密码"""

    password: str = Field(
        ...,
        min_length=6,
        max_length=128,
        description="新密码，至少 6 位",
    )
