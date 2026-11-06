from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from datetime import datetime, timedelta

from database.connection import get_db
from deps.auth import get_current_user
from models.schedule import Schedule
from models.task import Task
from models.user import User
from schemas.schedule import (
    ScheduleCreate,
    ScheduleUpdate,
    ScheduleResponse,
    AutoScheduleRequest,
    AutoScheduleResponse,
)
from models.time_slot import TimeSlot
from utils.time_utils import normalize_beijing_time

router = APIRouter(
    prefix="/schedules",
    tags=["日程管理"]
)

# 将时间统一转换为数据库使用的北京时间格式
def to_db_beijing_time(value: datetime) -> datetime:
    if value is None:
        return None

    return normalize_beijing_time(value).replace(tzinfo=None)

# 检查任务是否属于当前用户
def check_task_owner(task_id: int, user_id: int, db: Session):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.user_id == user_id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="任务不存在或无权操作"
        )

    return task


# 检查日程时间是否冲突（只在该用户自己的日程范围内比较）
def check_schedule_conflict(
    user_id: int,
    start_time,
    end_time,
    db: Session,
    exclude_schedule_id: int | None = None
):
    start_time = to_db_beijing_time(start_time)
    end_time = to_db_beijing_time(end_time)

    query = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Task.user_id == user_id,
        Schedule.status == "scheduled",
        Schedule.start_time < end_time,
        Schedule.end_time > start_time
    )

    # 修改日程时排除当前日程本身
    if exclude_schedule_id is not None:
        query = query.filter(
            Schedule.id != exclude_schedule_id
        )

    conflict = query.first()

    if conflict:
        raise HTTPException(
            status_code=409,
            detail="该时间段与已有日程冲突，请更换时间"
        )


# 创建日程
@router.post("/", response_model=ScheduleResponse, status_code=201)
def create_schedule(
    schedule_data: ScheduleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = current_user.id

    # 检查任务是否属于当前用户
    check_task_owner(schedule_data.task_id, user_id, db)

    # 检查时间冲突
    check_schedule_conflict(
        user_id,
        schedule_data.start_time,
        schedule_data.end_time,
        db
    )

    start_time = to_db_beijing_time(schedule_data.start_time)
    end_time = to_db_beijing_time(schedule_data.end_time)

    if start_time >= end_time:
        raise HTTPException(
            status_code=400,
            detail="日程结束时间必须晚于开始时间"
        )

    schedule = Schedule(
        task_id=schedule_data.task_id,
        start_time=start_time,
        end_time=end_time,
        status="scheduled"
    )

    db.add(schedule)
    db.commit()
    db.refresh(schedule)

    return schedule


# 查询当前登录用户的全部日程
@router.get("/", response_model=list[ScheduleResponse])
def get_schedules(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedules = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Task.user_id == current_user.id
    ).order_by(
        Schedule.start_time.asc()
    ).all()

    return schedules


# 查询单条日程
@router.get("/{schedule_id}", response_model=ScheduleResponse)
def get_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Schedule.id == schedule_id,
        Task.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="日程不存在或无权查看"
        )

    return schedule


# 修改日程
@router.put("/{schedule_id}", response_model=ScheduleResponse)
def update_schedule(
    schedule_id: int,
    schedule_data: ScheduleUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = current_user.id

    schedule = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Schedule.id == schedule_id,
        Task.user_id == user_id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="日程不存在或无权修改"
        )

    update_data = schedule_data.model_dump(exclude_unset=True)
    # 将传入的时间统一转换为北京时间
    if "start_time" in update_data and update_data["start_time"] is not None:
        update_data["start_time"] = to_db_beijing_time(
            update_data["start_time"]
        )

    if "end_time" in update_data and update_data["end_time"] is not None:
        update_data["end_time"] = to_db_beijing_time(
            update_data["end_time"]
        )

    # 确定修改后的任务 ID
    new_task_id = update_data.get(
        "task_id",
        schedule.task_id
    )

    # 检查新任务是否属于当前用户
    check_task_owner(new_task_id, user_id, db)

    # 确定修改后的时间
    new_start_time = update_data.get(
        "start_time",
        schedule.start_time
    )

    new_end_time = update_data.get(
        "end_time",
        schedule.end_time
    )

    if new_start_time is None or new_end_time is None:
        raise HTTPException(
            status_code=400,
            detail="日程开始时间和结束时间不能为空"
        )

    if new_start_time >= new_end_time:
        raise HTTPException(
            status_code=400,
            detail="日程结束时间必须晚于开始时间"
        )

    # 修改为 scheduled 时需要检查冲突
    new_status = update_data.get(
        "status",
        schedule.status
    )

    if new_status == "scheduled":
        check_schedule_conflict(
            user_id,
            new_start_time,
            new_end_time,
            db,
            exclude_schedule_id=schedule_id
        )

    # 更新字段
    for key, value in update_data.items():
        setattr(schedule, key, value)

    db.commit()
    db.refresh(schedule)

    return schedule


# 删除日程
@router.delete("/{schedule_id}")
def delete_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    schedule = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Schedule.id == schedule_id,
        Task.user_id == current_user.id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="日程不存在或无权删除"
        )

    db.delete(schedule)
    db.commit()

    return {
        "message": "日程删除成功"
    }


# 自动生成日程
@router.post(
    "/auto-generate",
    response_model=AutoScheduleResponse
)
def auto_generate_schedules(
    request: AutoScheduleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = current_user.id
    duration = request.duration_minutes

    # 统一将数据库中的时间转换为北京时间
    def normalize_time(value):
        if value is None:
            return None

        return to_db_beijing_time(value)

    # 1. 查询用户尚未完成的任务
    tasks = db.query(Task).filter(
        Task.user_id == user_id,
        Task.status.in_(["pending", "in_progress"])
    ).all()

    # 2. 查询用户已经安排的日程
    existing_schedules = db.query(Schedule).join(
        Task,
        Schedule.task_id == Task.id
    ).filter(
        Task.user_id == user_id,
        Schedule.status == "scheduled"
    ).all()

    # 已经有日程的任务不再重复安排
    scheduled_task_ids = {
        schedule.task_id
        for schedule in existing_schedules
    }

    tasks = [
        task for task in tasks
        if task.id not in scheduled_task_ids
    ]

    # 3. 按优先级和截止时间排序
    priority_order = {
        "high": 0,
        "medium": 1,
        "low": 2
    }

    tasks.sort(
        key=lambda task: (
            priority_order.get(task.priority, 3),
            normalize_time(task.due_date)
            if task.due_date else datetime.max,
            task.id
        )
    )

    # 4. 查询用户设置的空闲时间
    time_slots = db.query(TimeSlot).filter(
        TimeSlot.user_id == user_id
    ).order_by(
        TimeSlot.start_time.asc()
    ).all()

    if not time_slots:
        return {
            "message": "尚未设置空闲时间，请先添加空闲时间段",
            "created_count": 0,
            "schedules": []
        }

    if not tasks:
        return {
            "message": "没有需要安排的待办任务",
            "created_count": 0,
            "schedules": []
        }

    # 5. 按开始时间排序已有日程
    existing_schedules.sort(
        key=lambda item: normalize_time(item.start_time)
    )

    created_schedules = []

    # 6. 遍历每一个空闲时间段
    for slot in time_slots:

        slot_start = normalize_time(slot.start_time)
        slot_end = normalize_time(slot.end_time)

        cursor = slot_start

        # 找出与当前空闲时间段重叠的已有日程
        occupied = [
            schedule
            for schedule in existing_schedules
            if normalize_time(schedule.start_time) < slot_end
            and normalize_time(schedule.end_time) > slot_start
        ]

        # 按照已有日程的开始时间排序
        occupied.sort(
            key=lambda item: normalize_time(item.start_time)
        )

        # 在已有日程之间寻找空闲间隔
        free_gaps = []

        for schedule in occupied:
            occupied_start = normalize_time(schedule.start_time)
            occupied_end = normalize_time(schedule.end_time)

            if occupied_start > cursor:
                free_gaps.append((cursor, occupied_start))

            cursor = max(cursor, occupied_end)

        if cursor < slot_end:
            free_gaps.append((cursor, slot_end))

        # 7. 在空闲间隔内安排任务
        for gap_start, gap_end in free_gaps:

            cursor = gap_start

            while tasks:

                task_duration = timedelta(
                    minutes=duration
                )

                proposed_end = cursor + task_duration

                # 当前间隔不足以安排一个完整任务
                if proposed_end > gap_end:
                    break

                # 找到第一个能够在截止时间前完成的任务
                selected_index = None

                for index, task in enumerate(tasks):
                    if task.due_date is None:
                        selected_index = index
                        break

                    deadline = normalize_time(task.due_date)

                    if proposed_end <= deadline:
                        selected_index = index
                        break

                # 没有任务能在这个时间段内完成
                if selected_index is None:
                    break

                task = tasks.pop(selected_index)

                new_schedule = Schedule(
                    task_id=task.id,
                    start_time=cursor,
                    end_time=proposed_end,
                    status="scheduled"
                )

                db.add(new_schedule)
                created_schedules.append(new_schedule)

                # 下一个任务从当前任务结束时间开始
                cursor = proposed_end

    # 8. 保存所有生成的日程
    db.commit()

    for schedule in created_schedules:
        db.refresh(schedule)

    return {
        "message": (
            f"自动排程完成，共安排 {len(created_schedules)} 个任务"
            if created_schedules
            else "没有找到合适的时间段，暂未安排任务"
        ),
        "created_count": len(created_schedules),
        "schedules": created_schedules
    }
