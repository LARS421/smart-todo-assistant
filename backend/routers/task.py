from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database.connection import get_db
from models.task import Task
from models.user import User
from models.reminder import Reminder          # ← 顶部统一 import
from schemas.task import TaskCreate, TaskUpdate, TaskResponse
from utils.time_utils import normalize_beijing_time


router = APIRouter(
    prefix="/tasks",
    tags=["任务管理"]
)


def to_db_beijing_time(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return normalize_beijing_time(value).replace(tzinfo=None)


@router.post(
    "/",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED
)
def create_task(
    task_data: TaskCreate,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.id == task_data.user_id
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    task_values = task_data.model_dump()
    if task_values.get("due_date") is not None:
        task_values["due_date"] = to_db_beijing_time(task_values["due_date"])

    new_task = Task(**task_values)
    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    return new_task


@router.get("/", response_model=list[TaskResponse])
def get_tasks(
    user_id: int,
    db: Session = Depends(get_db)
):
    tasks = db.query(Task).filter(Task.user_id == user_id).all()
    return tasks


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    user_id: int,
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == user_id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    return task


@router.put("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    task_data: TaskUpdate,
    user_id: int,
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == user_id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    update_data = task_data.model_dump(exclude_unset=True)

    if "due_date" in update_data and update_data["due_date"] is not None:
        update_data["due_date"] = to_db_beijing_time(update_data["due_date"])

    for key, value in update_data.items():
        setattr(task, key, value)

    # ↓↓ 放在 for 循环外面，只执行一次 ↓↓
    if update_data.get("status") == "completed":
        db.query(Reminder).filter(
            Reminder.task_id == task.id,
            Reminder.status == "pending"
        ).update({"status": "cancelled"}, synchronize_session=False)

    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    user_id: int,
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == user_id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    # 把该任务的所有 pending 提醒取消掉
    db.query(Reminder).filter(
        Reminder.task_id == task.id,
        Reminder.status == "pending"
    ).update({"status": "cancelled"}, synchronize_session=False)

    db.delete(task)
    db.commit()

    return {"message": "任务删除成功"}
