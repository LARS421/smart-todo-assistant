from datetime import datetime
from zoneinfo import ZoneInfo

BEIJING_TZ = ZoneInfo("Asia/Shanghai")


def normalize_beijing_time(value: datetime) -> datetime:
    """统一转换为北京时间。"""

    if value.tzinfo is None:
        # 无时区时间按照北京时间解释
        value = value.replace(tzinfo=BEIJING_TZ)

    return value.astimezone(BEIJING_TZ)