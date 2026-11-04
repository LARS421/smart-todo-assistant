from datetime import datetime
from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    content: str
    notification_type: str
    is_read: bool
    sent_at: datetime | None
    created_at: datetime
