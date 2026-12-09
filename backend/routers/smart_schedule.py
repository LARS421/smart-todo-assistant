"""智能排期 API（成员 B 增量模块）。

端点：
    POST /api/smart-schedule/preview  预览排期方案，不写库
    POST /api/smart-schedule/apply    执行排期，写入日程并自动生成提醒

挂载方式（在 main.py 增加两行）：
    from routers.smart_schedule import router as smart_schedule_router
    app.include_router(smart_schedule_router)
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_current_user
from models.notification import Notification
from models.reminder import Reminder
from models.schedule import Schedule
from models.task import Task
from models.user import User
from services.smart_scheduler import (
    apply_plan,
    plan_schedule,
)

router = APIRouter(
    prefix="/smart-schedule",
    tags=["智能排期（成员B）"],
)


class SmartScheduleRequest(BaseModel):
    respect_work_hours: bool = Field(
        default=True,
        description="是否让空闲时段与用户偏好中的工作时段取交集",
    )
    days_ahead: int = Field(
        default=7,
        ge=1,
        le=30,
        description="未设置空闲时间时，自动展开未来多少天的工作时段",
    )


class SmartApplyRequest(SmartScheduleRequest):
    create_reminders: bool = Field(
        default=True,
        description="排期后是否自动生成提醒（仍受 reminder_enabled 偏好控制）",
    )
    minutes_before: int = Field(
        default=15,
        ge=0,
        le=240,
        description="提前多少分钟提醒",
    )


class PlannedItemOut(BaseModel):
    task_id: int
    title: str
    priority: str
    score: float
    duration_minutes: int
    start: datetime
    end: datetime
    schedule_id: int | None = None


class UnscheduledItemOut(BaseModel):
    task_id: int
    title: str
    priority: str
    duration_minutes: int
    reason: str


class SmartScheduleResponse(BaseModel):
    message: str
    work_window: str
    scheduled: list[PlannedItemOut]
    unscheduled: list[UnscheduledItemOut]
    reminder_count: int = 0


def _serialize(plan, reminder_count: int = 0, message: str = "") -> SmartScheduleResponse:
    return SmartScheduleResponse(
        message=message,
        work_window=plan.preference.label(),
        scheduled=[PlannedItemOut(**item.as_dict()) for item in plan.scheduled],
        unscheduled=[UnscheduledItemOut(**item) for item in plan.unscheduled],
        reminder_count=reminder_count,
    )


@router.post("/preview", response_model=SmartScheduleResponse)
def preview_smart_schedule(
    request: SmartScheduleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """只计算方案，不写库，供前端展示确认。"""
    plan = plan_schedule(
        db,
        current_user.id,
        respect_work_hours=request.respect_work_hours,
        days_ahead=request.days_ahead,
    )
    message = (
        f"预览完成：可安排 {len(plan.scheduled)} 个任务，"
        f"{len(plan.unscheduled)} 个任务无法安排"
    )
    return _serialize(plan, 0, message)


@router.post("/apply", response_model=SmartScheduleResponse)
def apply_smart_schedule(
    request: SmartApplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """执行排期：写 Schedule + 自动生成 Reminder。"""
    plan = plan_schedule(
        db,
        current_user.id,
        respect_work_hours=request.respect_work_hours,
        days_ahead=request.days_ahead,
    )

    written, reminder_count = apply_plan(
        db,
        current_user.id,
        plan,
        create_reminders=request.create_reminders,
        minutes_before=request.minutes_before,
    )

    message = (
        f"智能排期完成：新增 {written} 条日程，"
        f"自动生成 {reminder_count} 条提醒"
    )
    return _serialize(plan, reminder_count, message)


@router.delete("/reminders/auto")
def delete_auto_reminders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """清理本模块生成的待处理提醒（便于重复演示，不影响手动提醒）。"""
    reminders = (
        db.query(Reminder)
        .join(Task, Reminder.task_id == Task.id)
        .filter(
            Task.user_id == current_user.id,
            Reminder.status == "pending",
            Reminder.reminder_type == "system",
        )
        .all()
    )
    count = len(reminders)
    reminder_ids = [reminder.id for reminder in reminders]

    # 先删通知，避免 Notification.reminder_id 外键阻断提醒删除。
    if reminder_ids:
        db.query(Notification).filter(
            Notification.reminder_id.in_(reminder_ids)
        ).delete(synchronize_session=False)

    for reminder in reminders:
        db.delete(reminder)
    db.commit()
    return {"message": f"已清理 {count} 条待处理提醒"}
