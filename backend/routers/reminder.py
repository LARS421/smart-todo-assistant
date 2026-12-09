from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_current_user
from models.notification import Notification
from models.reminder import Reminder
from models.task import Task
from models.user import User
from schemas.reminder import ReminderCreate, ReminderUpdate, ReminderResponse
from utils.time_utils import normalize_beijing_time

router = APIRouter(prefix="/reminders", tags=["提醒管理"])


def get_own_task(task_id: int, user_id: int, db: Session) -> Task:
    """只返回属于当前用户的任务，否则 404（不暴露他人任务是否存在）"""
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == user_id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在或无权操作")
    return task


def get_own_reminder(reminder_id: int, user_id: int, db: Session) -> Reminder:
    """提醒本身没有 user_id，归属通过所属任务判定"""
    reminder = db.query(Reminder).join(
        Task,
        Reminder.task_id == Task.id
    ).filter(
        Reminder.id == reminder_id,
        Task.user_id == user_id
    ).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="提醒不存在或无权操作")
    return reminder


@router.post(
    "/",
    response_model=ReminderResponse,
    status_code=status.HTTP_201_CREATED
)
def create_reminder(
    data: ReminderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # 归属校验：只能给自己的任务设提醒
    get_own_task(data.task_id, current_user.id, db)

    remind_at = normalize_beijing_time(data.remind_at).replace(tzinfo=None)

    reminder = Reminder(
        task_id=data.task_id,
        remind_at=remind_at,
        reminder_type=data.reminder_type,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.get("/", response_model=list[ReminderResponse])
def list_reminders(
    task_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(Reminder).join(
        Task,
        Reminder.task_id == Task.id
    ).filter(
        Task.user_id == current_user.id
    )

    if task_id is not None:
        # 指定任务时，同样要先确认任务属于自己
        get_own_task(task_id, current_user.id, db)
        query = query.filter(Reminder.task_id == task_id)

    return query.order_by(Reminder.remind_at.asc()).all()


@router.put("/{reminder_id}", response_model=ReminderResponse)
def update_reminder(
    reminder_id: int,
    data: ReminderUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    reminder = get_own_reminder(reminder_id, current_user.id, db)

    update_data = data.model_dump(exclude_unset=True)

    # 如果要改挂到别的任务上，必须一并校验新任务的归属
    if "task_id" in update_data and update_data["task_id"] is not None:
        get_own_task(update_data["task_id"], current_user.id, db)

    if "remind_at" in update_data and update_data["remind_at"]:
        update_data["remind_at"] = normalize_beijing_time(
            update_data["remind_at"]
        ).replace(tzinfo=None)

    for k, v in update_data.items():
        setattr(reminder, k, v)

    db.commit()
    db.refresh(reminder)
    return reminder


@router.delete("/{reminder_id}")
def delete_reminder(
    reminder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    reminder = get_own_reminder(reminder_id, current_user.id, db)

    # Notification.reminder_id 是外键且没有级联删除，
    # 必须先删通知，再删提醒（SQLite 已开启 foreign_keys）。
    db.query(Notification).filter(
        Notification.reminder_id == reminder.id
    ).delete(synchronize_session=False)

    db.delete(reminder)
    db.commit()
    return {"message": "提醒删除成功"}
