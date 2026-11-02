from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database.connection import get_db
from models.task import Task
from models.user import User
from schemas.task import TaskCreate, TaskUpdate, TaskResponse


router = APIRouter(
    prefix="/tasks",
    tags=["任务管理"]
)


# 创建任务
@router.post(
    "/",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED
)
def create_task(
    task_data: TaskCreate,
    db: Session = Depends(get_db)
):
    # 检查用户是否存在
    user = db.query(User).filter(
        User.id == task_data.user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="用户不存在"
        )

    # 创建任务
    new_task = Task(**task_data.model_dump())

    db.add(new_task)
    db.commit()
    db.refresh(new_task)

    return new_task


# 查询任务列表
@router.get("/", response_model=list[TaskResponse])
def get_tasks(
    user_id: int,
    db: Session = Depends(get_db)
):
    tasks = db.query(Task).filter(
        Task.user_id == user_id
    ).all()

    return tasks


# 查询单个任务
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
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    return task


# 修改任务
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
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    update_data = task_data.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(task, key, value)

    db.commit()
    db.refresh(task)

    return task


# 删除任务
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
        raise HTTPException(
            status_code=404,
            detail="任务不存在"
        )

    db.delete(task)
    db.commit()

    return {
        "message": "任务删除成功"
    }