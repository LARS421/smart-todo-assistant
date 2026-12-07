"""智能排期算法（成员 B 增量模块）。

设计目标：
    在已有 routers/schedule.py 的 auto-generate 之上做「增量增强」，
    不修改任何组员已有的文件。本模块只增加三种能力：
      1. 读取 UserPreference：工作时段、专注时长、休息时长真正参与排期；
      2. 智能估算每个任务的时长（从标题/描述中提取，而非全局写死 60 分钟）；
      3. 优先级 + 截止紧急度 + 短任务优先的加权评分排序。

时间约定：
    与项目保持一致，数据库里存的是「naive 北京时间」（无 tzinfo）。
    本模块所有 datetime 都是 naive 北京时间，不做 UTC 转换。

复杂度：
    设 n 为待排任务数、m 为时间窗/已排日程数量。
    排序 O(n log n)，空闲槽扫描 O(m log m)，贪心放置 O(n·m)。
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from models.reminder import Reminder
from models.schedule import Schedule
from models.task import Task
from models.time_slot import TimeSlot
from models.user_preference import UserPreference
from utils.time_utils import BEIJING_TZ

# 优先级 -> 数值权重（与项目 low/medium/high 保持一致）
PRIORITY_WEIGHT: dict[str, float] = {
    "high": 5.0,
    "medium": 3.0,
    "low": 1.0,
}

# 评分权重：优先级 0.5 + 截止紧急度 0.3 + 短任务优先 0.2
W_PRIORITY = 0.5
W_URGENCY = 0.3
W_SHORTNESS = 0.2

# 时长提取规则：先匹配小时，再匹配分钟
_DURATION_PATTERNS = [
    (re.compile(r"(\d+(?:\.\d+)?)\s*(?:小时|个小时|hours?|hrs?)", re.I), 60.0),
    (re.compile(r"(\d+(?:\.\d+)?)\s*(?:分钟|分\b|minutes?|mins?)", re.I), 1.0),
]
_HALF_HOUR = re.compile(r"半\s*小时")

MIN_DURATION = 5
MAX_DURATION = 480


@dataclass
class Preference:
    """排期所需的用户偏好（缺行时用项目默认值兜底）。"""

    work_start: time = time(9, 0)
    work_end: time = time(18, 0)
    focus_minutes: int = 60
    break_minutes: int = 10
    reminder_enabled: bool = True

    @classmethod
    def from_row(cls, row: UserPreference | None) -> "Preference":
        if row is None:
            return cls()
        return cls(
            work_start=row.work_start_time or time(9, 0),
            work_end=row.work_end_time or time(18, 0),
            focus_minutes=max(MIN_DURATION, int(row.focus_duration or 60)),
            break_minutes=max(0, int(row.break_duration or 0)),
            reminder_enabled=bool(row.reminder_enabled),
        )

    def label(self) -> str:
        return f"{self.work_start.strftime('%H:%M')}-{self.work_end.strftime('%H:%M')}"


@dataclass
class PlannedItem:
    """一条排期建议（尚未落库）。"""

    task_id: int
    title: str
    priority: str
    score: float
    duration_minutes: int
    start: datetime
    end: datetime
    schedule_id: int | None = None

    def as_dict(self) -> dict:
        return {
            "task_id": self.task_id,
            "title": self.title,
            "priority": self.priority,
            "score": self.score,
            "duration_minutes": self.duration_minutes,
            "start": self.start,
            "end": self.end,
            "schedule_id": self.schedule_id,
        }


@dataclass
class PlanResult:
    scheduled: list[PlannedItem]
    unscheduled: list[dict]
    windows: list[tuple[datetime, datetime]]
    preference: Preference

    def as_dict(self) -> dict:
        return {
            "scheduled": [item.as_dict() for item in self.scheduled],
            "unscheduled": self.unscheduled,
            "windows": [
                (start, end) for start, end in self.windows
            ],
            "preference": self.preference,
        }


def now_beijing_naive() -> datetime:
    """当前 naive 北京时间，与入库格式对齐。"""
    return datetime.now(BEIJING_TZ).replace(tzinfo=None)


def _naive(value: datetime | None) -> datetime | None:
    """数据库可能返回带时区的时间（Postgres），统一转成 naive 北京时间。"""
    if value is None:
        return None
    if value.tzinfo is None:
        return value
    return value.astimezone(BEIJING_TZ).replace(tzinfo=None)


def load_preference(db: Session, user_id: int) -> Preference:
    row = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user_id)
        .first()
    )
    return Preference.from_row(row)


def estimate_duration_minutes(task: Task, default_minutes: int) -> int:
    """从标题/描述提取时长，提取失败则用用户专注时长兜底。

    例：'写报告 60分钟' -> 60；'看2小时书' -> 120；'半小时会议' -> 30。
    """
    text = f"{task.title or ''} {task.description or ''}"

    if _HALF_HOUR.search(text):
        return 30

    for pattern, factor in _DURATION_PATTERNS:
        matched = pattern.search(text)
        if matched:
            value = float(matched.group(1)) * factor
            if MIN_DURATION <= value <= MAX_DURATION:
                return int(round(value))

    return max(MIN_DURATION, int(default_minutes))


def priority_score(task: Task, now: datetime, default_minutes: int) -> float:
    """加权评分：优先级 0.5 + 截止紧急度 0.3 + 短任务优先 0.2。"""
    priority = PRIORITY_WEIGHT.get(
        getattr(task, "priority", "medium"), 3.0
    ) / 5.0

    due = _naive(getattr(task, "due_date", None))
    if due is None:
        urgency = 0.0
    else:
        hours_left = (due - now).total_seconds() / 3600
        # 已逾期最紧急；72 小时之外线性衰减到 0
        urgency = 1.0 if hours_left <= 0 else max(0.0, 1.0 - hours_left / 72.0)

    duration = estimate_duration_minutes(task, default_minutes)
    shortness = max(0.0, 1.0 - duration / 240.0)

    return round(
        W_PRIORITY * priority + W_URGENCY * urgency + W_SHORTNESS * shortness,
        4,
    )


def work_window(day: date, pref: Preference) -> tuple[datetime, datetime]:
    """某一天的工作时间窗，来自 UserPreference。"""
    return (
        datetime.combine(day, pref.work_start),
        datetime.combine(day, pref.work_end),
    )


def _intersect(
    a: tuple[datetime, datetime],
    b: tuple[datetime, datetime],
) -> tuple[datetime, datetime] | None:
    start = max(a[0], b[0])
    end = min(a[1], b[1])
    return (start, end) if start < end else None


def _merge(
    windows: list[tuple[datetime, datetime]],
) -> list[tuple[datetime, datetime]]:
    """合并重叠区间，避免同一时段被扫描两次。"""
    cleaned = sorted((s, e) for s, e in windows if s < e)
    if not cleaned:
        return []
    merged = [list(cleaned[0])]
    for start, end in cleaned[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return [(s, e) for s, e in merged]


def build_windows(
    time_slots: list[TimeSlot],
    pref: Preference,
    now: datetime,
    respect_work_hours: bool = True,
    days_ahead: int = 7,
) -> list[tuple[datetime, datetime]]:
    """生成可用时间窗。

    优先使用用户显式设置的 TimeSlot，并与工作时段取交集。
    若没有 TimeSlot，则按偏好自动展开未来 days_ahead 天的工作时段。
    若交集为空（例如用户只在晚上有空），降级退回原始 TimeSlot，
    避免算法在无可用窗时直接失效。
    """
    raw = []
    for slot in time_slots:
        start = _naive(slot.start_time)
        end = _naive(slot.end_time)
        if start and end and start < end:
            raw.append((start, end))

    if not raw:
        derived = []
        for offset in range(days_ahead):
            day = now.date() + timedelta(days=offset)
            window = work_window(day, pref)
            if window[1] > now:
                derived.append((max(window[0], now), window[1]))
        return _merge(derived)

    if respect_work_hours:
        intersected = []
        for window in raw:
            for offset in range(-1, 2):
                day = window[0].date() + timedelta(days=offset)
                hit = _intersect(window, work_window(day, pref))
                if hit:
                    intersected.append(hit)
        if intersected:
            return _merge(intersected)

    return _merge(raw)


def free_gaps(
    windows: list[tuple[datetime, datetime]],
    occupied: list[tuple[datetime, datetime]],
) -> list[dict]:
    """从可用时间窗中扣掉已排日程，得到空闲间隔。"""
    gaps: list[dict] = []
    for window_start, window_end in windows:
        cursor = window_start
        overlaps = sorted(
            (
                o for o in occupied
                if o[0] < window_end and o[1] > window_start
            ),
            key=lambda item: item[0],
        )
        for busy_start, busy_end in overlaps:
            if busy_start > cursor:
                gaps.append(
                    {"start": cursor, "end": min(busy_start, window_end), "active": True}
                )
            cursor = max(cursor, busy_end)
        if cursor < window_end:
            gaps.append(
                {"start": cursor, "end": window_end, "active": True}
            )
    return gaps


def plan_schedule(
    db: Session,
    user_id: int,
    now: datetime | None = None,
    respect_work_hours: bool = True,
    days_ahead: int = 7,
) -> PlanResult:
    """生成智能排期方案（只读，不写库）。"""
    current = now or now_beijing_naive()
    pref = load_preference(db, user_id)

    tasks = (
        db.query(Task)
        .filter(Task.user_id == user_id, Task.status.in_(["pending", "in_progress"]))
        .all()
    )

    existing = (
        db.query(Schedule)
        .join(Task, Schedule.task_id == Task.id)
        .filter(Task.user_id == user_id, Schedule.status == "scheduled")
        .all()
    )
    already_scheduled = {item.task_id for item in existing}

    candidates = [
        task for task in tasks if task.id not in already_scheduled
    ]
    if not candidates:
        return PlanResult([], [], [], pref)

    time_slots = (
        db.query(TimeSlot)
        .filter(TimeSlot.user_id == user_id)
        .order_by(TimeSlot.start_time.asc())
        .all()
    )
    windows = build_windows(
        time_slots, pref, current, respect_work_hours, days_ahead
    )

    occupied = [
        (_naive(item.start_time), _naive(item.end_time))
        for item in existing
    ]
    gaps = free_gaps(windows, occupied)

    ranked = sorted(
        candidates,
        key=lambda task: (
            -priority_score(task, current, pref.focus_minutes),
            task.id,
        ),
    )

    scheduled: list[PlannedItem] = []
    unscheduled: list[dict] = []
    break_delta = timedelta(minutes=pref.break_minutes)

    for task in ranked:
        duration = estimate_duration_minutes(task, pref.focus_minutes)
        due = _naive(getattr(task, "due_date", None))
        placed = False

        for gap in gaps:
            if not gap["active"]:
                continue
            start = max(gap["start"], current)
            end = start + timedelta(minutes=duration)
            if end > gap["end"]:
                continue
            if due is not None and end > due:
                continue

            scheduled.append(
                PlannedItem(
                    task_id=task.id,
                    title=task.title,
                    priority=task.priority,
                    score=priority_score(task, current, pref.focus_minutes),
                    duration_minutes=duration,
                    start=start,
                    end=end,
                )
            )
            gap["start"] = end + break_delta
            if gap["start"] >= gap["end"]:
                gap["active"] = False
            placed = True
            break

        if not placed:
            if due is not None and due < current:
                reason = "任务已逾期，且无可用时段"
            elif not windows:
                reason = "没有可用时间窗，请设置空闲时间或检查工作时段"
            else:
                reason = "空闲时间不足以容纳该任务或无法在截止前完成"
            unscheduled.append(
                {
                    "task_id": task.id,
                    "title": task.title,
                    "priority": task.priority,
                    "duration_minutes": duration,
                    "reason": reason,
                }
            )

    return PlanResult(scheduled, unscheduled, windows, pref)


def apply_plan(
    db: Session,
    user_id: int,
    plan: PlanResult,
    create_reminders: bool = True,
    minutes_before: int = 15,
    now: datetime | None = None,
) -> tuple[int, int]:
    """落库：写入 Schedule，并按偏好自动写入 Reminder。

    返回 (写入日程数, 写入提醒数)。
    """
    pref = load_preference(db, user_id)

    live = (
        db.query(Schedule)
        .join(Task, Schedule.task_id == Task.id)
        .filter(Task.user_id == user_id, Schedule.status == "scheduled")
        .all()
    )
    live_intervals = [
        (_naive(item.start_time), _naive(item.end_time)) for item in live
    ]
    live_task_ids = {item.task_id for item in live}

    written: list[PlannedItem] = []
    for item in plan.scheduled:
        if item.task_id in live_task_ids:
            continue
        conflict = any(
            start < item.end and end > item.start
            for start, end in live_intervals
        )
        if conflict:
            continue

        schedule = Schedule(
            task_id=item.task_id,
            start_time=item.start,
            end_time=item.end,
            status="scheduled",
        )
        db.add(schedule)
        db.flush()
        item.schedule_id = schedule.id
        written.append(item)
        live_intervals.append((item.start, item.end))
        live_task_ids.add(item.task_id)

    db.commit()

    reminder_count = 0
    if create_reminders and pref.reminder_enabled:
        current = now or now_beijing_naive()
        for item in written:
            exists = (
                db.query(Reminder)
                .filter(
                    Reminder.task_id == item.task_id,
                    Reminder.status == "pending",
                )
                .first()
            )
            if exists:
                continue
            remind_at = item.start - timedelta(minutes=minutes_before)
            db.add(
                Reminder(
                    task_id=item.task_id,
                    remind_at=max(remind_at, current),
                    reminder_type="system",
                    status="pending",
                    overdue_reminded=False,
                )
            )
            reminder_count += 1
        db.commit()

    return len(written), reminder_count
