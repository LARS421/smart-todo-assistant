
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database.connection import get_db
from models.time_slot import TimeSlot
from schemas.time_slot import (
    TimeSlotCreate,
    TimeSlotUpdate,
    TimeSlotResponse,
)

router = APIRouter(
    prefix="/time-slots",
    tags=["空闲时间管理"]
)


# 检查空闲时间是否与已有时间段重叠
def check_time_slot_conflict(
    user_id: int,
    start_time,
    end_time,
    db: Session,
    exclude_slot_id: int | None = None
):
    query = db.query(TimeSlot).filter(
        TimeSlot.user_id == user_id,
        TimeSlot.start_time < end_time,
        TimeSlot.end_time > start_time
    )

    # 修改时间段时排除自身
    if exclude_slot_id is not None:
        query = query.filter(
            TimeSlot.id != exclude_slot_id
        )

    conflict = query.first()

    if conflict:
        raise HTTPException(
            status_code=409,
            detail="该时间段与已有空闲时间重叠"
        )


# 创建空闲时间段
@router.post("/", response_model=TimeSlotResponse, status_code=201)
def create_time_slot(
    user_id: int,
    slot_data: TimeSlotCreate,
    db: Session = Depends(get_db)
):
    check_time_slot_conflict(
        user_id,
        slot_data.start_time,
        slot_data.end_time,
        db
    )

    time_slot = TimeSlot(
        user_id=user_id,
        start_time=slot_data.start_time,
        end_time=slot_data.end_time
    )

    db.add(time_slot)
    db.commit()
    db.refresh(time_slot)

    return time_slot


# 查询用户的全部空闲时间段
@router.get("/", response_model=list[TimeSlotResponse])
def get_time_slots(
    user_id: int,
    db: Session = Depends(get_db)
):
    return db.query(TimeSlot).filter(
        TimeSlot.user_id == user_id
    ).order_by(
        TimeSlot.start_time.asc()
    ).all()


# 查询单个空闲时间段
@router.get("/{slot_id}", response_model=TimeSlotResponse)
def get_time_slot(
    slot_id: int,
    user_id: int,
    db: Session = Depends(get_db)
):
    time_slot = db.query(TimeSlot).filter(
        TimeSlot.id == slot_id,
        TimeSlot.user_id == user_id
    ).first()

    if not time_slot:
        raise HTTPException(
            status_code=404,
            detail="空闲时间段不存在"
        )

    return time_slot


# 修改空闲时间段
@router.put("/{slot_id}", response_model=TimeSlotResponse)
def update_time_slot(
    slot_id: int,
    user_id: int,
    slot_data: TimeSlotUpdate,
    db: Session = Depends(get_db)
):
    time_slot = db.query(TimeSlot).filter(
        TimeSlot.id == slot_id,
        TimeSlot.user_id == user_id
    ).first()

    if not time_slot:
        raise HTTPException(
            status_code=404,
            detail="空闲时间段不存在"
        )

    update_data = slot_data.model_dump(exclude_unset=True)

    new_start_time = update_data.get(
        "start_time",
        time_slot.start_time
    )

    new_end_time = update_data.get(
        "end_time",
        time_slot.end_time
    )

    if new_start_time is None or new_end_time is None:
        raise HTTPException(
            status_code=400,
            detail="开始时间和结束时间不能为空"
        )

    if new_start_time >= new_end_time:
        raise HTTPException(
            status_code=400,
            detail="结束时间必须晚于开始时间"
        )

    check_time_slot_conflict(
        user_id,
        new_start_time,
        new_end_time,
        db,
        exclude_slot_id=slot_id
    )

    for key, value in update_data.items():
        setattr(time_slot, key, value)

    db.commit()
    db.refresh(time_slot)

    return time_slot


# 删除空闲时间段
@router.delete("/{slot_id}")
def delete_time_slot(
    slot_id: int,
    user_id: int,
    db: Session = Depends(get_db)
):
    time_slot = db.query(TimeSlot).filter(
        TimeSlot.id == slot_id,
        TimeSlot.user_id == user_id
    ).first()

    if not time_slot:
        raise HTTPException(
            status_code=404,
            detail="空闲时间段不存在"
        )

    db.delete(time_slot)
    db.commit()

    return {
        "message": "空闲时间删除成功"
    }
