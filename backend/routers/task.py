
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_current_user
from models.task import Task
from models.user import User
from models.reminder import Reminder
from models.notification import Notification
from models.schedule import Schedule
from schemas.task import (
    TaskCreate,
    TaskUpdate,
    TaskResponse,
    TaskParseRequest,
    TaskParseResponse,
)
from utils.natural_language_parser import parse_natural_language_task
from utils.time_utils import normalize_beijing_time


router = APIRouter(
    prefix="/tasks",
    tags=["任务管理"]
)


# 自然语言解析任务
# 只负责解析，不会直接写入数据库
@router.post(
    "/parse",
    response_model=TaskParseResponse
)
def parse_task(
    request: TaskParseRequest
):
    try:
        result = parse_natural_language_task(request.text)
        return result

    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=str(e)
        )


# 转换为数据库使用的无时区北京时间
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    task_values = task_data.model_dump()

    # 任务归属由登录态决定，客户端无法指定
    task_values["user_id"] = current_user.id

    if task_values.get("due_date") is not None:
        task_values["due_date"] = to_db_beijing_time(
            task_values["due_date"]
        )

    new_task = Task(**task_values)
    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    return new_task


@router.get("/", response_model=list[TaskResponse])
def get_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    tasks = db.query(Task).filter(
        Task.user_id == current_user.id
    ).all()
    return tasks


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == current_user.id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    return task


@router.put("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    task_data: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == current_user.id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    update_data = task_data.model_dump(exclude_unset=True)

    # 归属字段不许通过更新接口篡改
    update_data.pop("user_id", None)

    if "due_date" in update_data and update_data["due_date"] is not None:
        update_data["due_date"] = to_db_beijing_time(
            update_data["due_date"]
        )

    for key, value in update_data.items():
        setattr(task, key, value)

    # 任务完成时，取消该任务所有待发送的提醒
    if update_data.get("status") == "completed":
        db.query(Reminder).filter(
            Reminder.task_id == task.id,
            Reminder.status == "pending"
        ).update(
            {"status": "cancelled"},
            synchronize_session=False
        )

    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == current_user.id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    # 外键都是 RESTRICT（不级联），必须按依赖顺序手动清理子记录：
    # 1) 通知表通过 reminder_id 引用提醒，先删通知
    # 2) 再删该任务的所有提醒（含 sent / cancelled / 逾期自动补的）
    # 3) 再删关联的日程
    # 4) 最后删任务本身
    reminder_ids = [
        r[0] for r in db.query(Reminder.id).filter(
            Reminder.task_id == task.id
        ).all()
    ]
    if reminder_ids:
        db.query(Notification).filter(
            Notification.reminder_id.in_(reminder_ids)
        ).delete(synchronize_session=False)

    db.query(Reminder).filter(Reminder.task_id == task.id).delete(
        synchronize_session=False
    )
    db.query(Schedule).filter(Schedule.task_id == task.id).delete(
        synchronize_session=False
    )

    db.delete(task)
    db.commit()

    return {"message": "任务删除成功"}
