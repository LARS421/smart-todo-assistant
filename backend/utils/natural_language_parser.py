
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo


BEIJING_TZ = ZoneInfo("Asia/Shanghai")


def chinese_number_to_int(value: str) -> int:
    """将简单中文数字转换为整数"""

    if value.isdigit():
        return int(value)

    numbers = {
        "零": 0,
        "一": 1,
        "二": 2,
        "两": 2,
        "三": 3,
        "四": 4,
        "五": 5,
        "六": 6,
        "七": 7,
        "八": 8,
        "九": 9,
    }

    if value == "十":
        return 10

    if "十" in value:
        parts = value.split("十")

        tens = numbers.get(parts[0], 1) if parts[0] else 1
        units = numbers.get(parts[1], 0) if len(parts) > 1 and parts[1] else 0

        return tens * 10 + units

    return numbers.get(value, 0)


def parse_natural_language_task(text: str) -> dict:
    """解析自然语言任务，提取标题、优先级和截止时间"""

    now = datetime.now(BEIJING_TZ)

    original_text = text.strip()
    remaining_text = original_text

    
    # 1. 识别优先级
    priority = "medium"

    priority_patterns = {
        "high": [
            r"高优先级",
            r"优先级高",
            r"紧急",
            r"尽快",
        ],
        "low": [
            r"低优先级",
            r"优先级低",
            r"不着急",
        ],
        "medium": [
            r"中优先级",
            r"优先级中",
            r"普通优先级",
        ],
    }

    # 收集识别到的所有优先级
    detected_priorities = set()

    for level, patterns in priority_patterns.items():
        for pattern in patterns:
            if re.search(pattern, remaining_text):
                detected_priorities.add(level)
                remaining_text = re.sub(
                    pattern, "", remaining_text
                )

    # 如果出现多个不同的优先级，直接报错
    if len(detected_priorities) > 1:
        raise ValueError(
            "检测到多个不同的优先级，请修改输入后重试"
        )

    # 如果只识别到一个优先级，就采用该优先级
    if detected_priorities:
        priority = detected_priorities.pop()

    # 2. 识别日期
    target_date = now.date()
    has_date = False

    date_patterns = {
        "今天": 0,
        "今日": 0,
        "明天": 1,
        "明日": 1,
        "后天": 2,
    }

    for word, offset in date_patterns.items():
        if word in remaining_text:
            target_date = (now + timedelta(days=offset)).date()
            remaining_text = remaining_text.replace(word, "")
            has_date = True
            break

    # 3. 识别具体时间
    hour = None
    minute = 0

    # 先识别 15:30、15：30 这样的时间
    colon_match = re.search(
        r"(?:(上午|中午|下午|晚上|凌晨)\s*)?(\d{1,2})[:：](\d{2})",
        remaining_text
    )

    if colon_match:
        period = colon_match.group(1)
        hour = int(colon_match.group(2))
        minute = int(colon_match.group(3))

        remaining_text = (
            remaining_text[:colon_match.start()]
            + remaining_text[colon_match.end():]
        )

    else:
        # 再识别 下午三点、上午九点半 等表达
        chinese_time_match = re.search(
            r"(上午|中午|下午|晚上|凌晨)?\s*"
            r"([零一二两三四五六七八九十\d]+)点"
            r"(半|([零一二两三四五六七八九十\d]+)分)?",
            remaining_text
        )

        if chinese_time_match:
            period = chinese_time_match.group(1)
            hour = chinese_number_to_int(chinese_time_match.group(2))

            if chinese_time_match.group(3) == "半":
                minute = 30
            elif chinese_time_match.group(4):
                minute = chinese_number_to_int(
                    chinese_time_match.group(4)
                )

            remaining_text = (
                remaining_text[:chinese_time_match.start()]
                + remaining_text[chinese_time_match.end():]
            )

        else:
            period = None

    # 4. 根据上午、下午、晚上等修正小时
    if hour is not None:
        if period in ("下午", "晚上") and 1 <= hour <= 11:
            hour += 12
        elif period == "中午" and 1 <= hour <= 10:
            hour += 12
        elif period in ("上午", "凌晨") and hour == 12:
            hour = 0

        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            raise ValueError("识别到的时间不合法")

        due_date = datetime(
            target_date.year,
            target_date.month,
            target_date.day,
            hour,
            minute,
            tzinfo=BEIJING_TZ
        )

    elif has_date:
        # 只有日期没有具体时间时，暂定当天 23:59
        due_date = datetime(
            target_date.year,
            target_date.month,
            target_date.day,
            23,
            59,
            tzinfo=BEIJING_TZ
        )

    else:
        due_date = None

    # 5. 清理任务标题
    title = remaining_text.strip()

    title = re.sub(
        r"^[，,。；;：:\s]+|[，,。；;：:\s]+$",
        "",
        title
    )

    title = re.sub(r"\s+", " ", title)

    if not title:
        raise ValueError("没有识别到有效的任务标题")

    return {
        "title": title,
        "priority": priority,
        "due_date": due_date,
    }
