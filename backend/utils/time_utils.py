from datetime import datetime, timezone
from zoneinfo import ZoneInfo

BEIJING_TZ = ZoneInfo("Asia/Shanghai")


def beijing_now_naive() -> datetime:
    """当前北京时间（无 tzinfo），用于数据库 timestamp without time zone 列。"""

    return datetime.now(BEIJING_TZ).replace(tzinfo=None)


def utc_now_naive() -> datetime:
    """当前 UTC 时间（无 tzinfo），用于登录会话等内部时间。"""

    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_beijing_time(value: datetime) -> datetime:
    """统一转换为北京时间。"""

    if value.tzinfo is None:
        # 无时区时间按照北京时间解释
        value = value.replace(tzinfo=BEIJING_TZ)

    return value.astimezone(BEIJING_TZ)