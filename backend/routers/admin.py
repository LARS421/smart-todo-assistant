
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_current_admin
from models.auth_session import AuthSession
from models.feedback import Feedback
from models.notification import Notification
from models.reminder import Reminder
from models.schedule import Schedule
from models.task import Task
from models.task_category import TaskCategory
from models.time_slot import TimeSlot
from models.user import User
from models.user_preference import UserPreference
from routers.auth import _hash_password
from schemas.admin import (
    AdminUserOut,
    ResetPasswordRequest,
    UpdateStatusRequest,
)

router = APIRouter(prefix="/admin", tags=["管理员"])


def _get_user_or_404(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    return user


def _task_ids_of_user(db: Session, user_id: int) -> list[int]:
    rows = db.query(Task.id).filter(Task.user_id == user_id).all()
    return [row[0] for row in rows]


def _count_active_admins(db: Session) -> int:
    return int(
        db.query(func.count(User.id))
        .filter(User.is_admin == True, User.is_active == True)  # noqa: E712
        .scalar() or 0
    )


@router.get("/users", response_model=list[AdminUserOut])
def list_users(
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """列出全部用户及其数据量统计"""
    users = db.query(User).order_by(User.id).all()
    result: list[AdminUserOut] = []

    for user in users:
        task_ids = _task_ids_of_user(db, user.id)
        task_count = len(task_ids)

        schedule_count = 0
        if task_ids:
            schedule_count = int(
                db.query(func.count(Schedule.id))
                .filter(Schedule.task_id.in_(task_ids))
                .scalar() or 0
            )

        time_slot_count = int(
            db.query(func.count(TimeSlot.id))
            .filter(TimeSlot.user_id == user.id)
            .scalar() or 0
        )
        notification_count = int(
            db.query(func.count(Notification.id))
            .filter(Notification.user_id == user.id)
            .scalar() or 0
        )

        result.append(
            AdminUserOut(
                id=user.id,
                username=user.username,
                email=user.email,
                is_admin=user.is_admin,
                is_active=user.is_active,
                created_at=user.created_at,
                task_count=task_count,
                schedule_count=schedule_count,
                time_slot_count=time_slot_count,
                notification_count=notification_count,
            )
        )

    return result


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    data: UpdateStatusRequest,
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """启用或禁用某个账号；禁用后该用户的登录会话立即失效"""
    user = _get_user_or_404(db, user_id)

    if user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="不能修改自己的账号状态")

    if not data.is_active:
        if user.is_admin and _count_active_admins(db) <= 1:
            raise HTTPException(
                status_code=400,
                detail="系统至少需要保留一个启用状态的管理员",
            )
        # 立即踢下线：删掉该用户所有会话
        db.query(AuthSession).filter(AuthSession.user_id == user.id).delete(
            synchronize_session=False
        )

    user.is_active = data.is_active
    db.commit()
    db.refresh(user)

    return {
        "message": "账号已启用" if data.is_active else "账号已禁用",
        "user_id": user.id,
        "is_active": user.is_active,
    }


@router.post("/users/{user_id}/reset-password")
def reset_password(
    user_id: int,
    data: ResetPasswordRequest,
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """管理员重置某个用户的密码，并让其原有登录全部失效"""
    user = _get_user_or_404(db, user_id)

    user.password_hash = _hash_password(data.password)
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete(
        synchronize_session=False
    )
    db.commit()

    return {"message": "密码已重置，该用户需要重新登录", "user_id": user.id}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """删除用户及其全部数据（任务、日程、空闲时间、提醒、通知、会话）"""
    user = _get_user_or_404(db, user_id)

    if user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="不能删除自己的账号")

    if user.is_admin and _count_active_admins(db) <= 1:
        raise HTTPException(
            status_code=400,
            detail="系统至少需要保留一个管理员",
        )

    task_ids = _task_ids_of_user(db, user.id)

    # 外键顺序：通知 -> 提醒/日程 -> 任务 -> 用户。
    # 通知的 reminder_id 是外键，必须先于提醒删除。
    db.query(Notification).filter(Notification.user_id == user.id).delete(
        synchronize_session=False
    )

    if task_ids:
        db.query(Reminder).filter(Reminder.task_id.in_(task_ids)).delete(
            synchronize_session=False
        )
        db.query(Schedule).filter(Schedule.task_id.in_(task_ids)).delete(
            synchronize_session=False
        )

    db.query(Feedback).filter(Feedback.user_id == user.id).delete(
        synchronize_session=False
    )
    db.query(UserPreference).filter(UserPreference.user_id == user.id).delete(
        synchronize_session=False
    )
    db.query(Task).filter(Task.user_id == user.id).delete(
        synchronize_session=False
    )
    # tasks.category_id 引用 task_categories，必须在删除任务之后再删分类。
    db.query(TaskCategory).filter(TaskCategory.user_id == user.id).delete(
        synchronize_session=False
    )
    db.query(TimeSlot).filter(TimeSlot.user_id == user.id).delete(
        synchronize_session=False
    )
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete(
        synchronize_session=False
    )

    db.delete(user)
    db.commit()

    return {"message": "用户及其全部数据已删除", "user_id": user_id}
