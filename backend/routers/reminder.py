from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database.connection import get_db
from models.reminder import Reminder
from models.task import Task
from schemas.reminder import ReminderCreate, ReminderUpdate, ReminderResponse
from utils.time_utils import normalize_beijing_time

router = APIRouter(prefix="/reminders", tags=["提醒管理"])


@router.post(
    "/",
    response_model=ReminderResponse,
    status_code=status.HTTP_201_CREATED
)
def create_reminder(data: ReminderCreate, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == data.task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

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
    user_id: int | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Reminder)
    if task_id:
        query = query.filter(Reminder.task_id == task_id)
    return query.all()


@router.put("/{reminder_id}", response_model=ReminderResponse)
def update_reminder(
    reminder_id: int,
    data: ReminderUpdate,
    db: Session = Depends(get_db)
):
    reminder = db.query(Reminder).filter(Reminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="提醒不存在")

    update_data = data.model_dump(exclude_unset=True)
    if "remind_at" in update_data and update_data["remind_at"]:
        update_data["remind_at"] = normalize_beijing_time(update_data["remind_at"]).replace(tzinfo=None)

    for k, v in update_data.items():
        setattr(reminder, k, v)

    db.commit()
    db.refresh(reminder)
    return reminder


@router.delete("/{reminder_id}")
def delete_reminder(reminder_id: int, db: Session = Depends(get_db)):
    reminder = db.query(Reminder).filter(Reminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="提醒不存在")
    db.delete(reminder)
    db.commit()
    return {"message": "提醒删除成功"}
