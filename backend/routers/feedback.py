
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database.connection import get_db
from deps.auth import get_current_admin, get_current_user
from models.feedback import Feedback
from models.user import User
from schemas.feedback import (
    FeedbackCreate,
    FeedbackOut,
    UpdateFeedbackStatusRequest,
)

router = APIRouter(prefix="/feedback", tags=["使用反馈"])


@router.post("", response_model=FeedbackOut)
def create_feedback(
    data: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """普通用户提交使用反馈（管理员也可提交）"""
    feedback = Feedback(
        user_id=current_user.id,
        username=current_user.username,
        content=data.content,
        status="pending",
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return feedback


@router.get("", response_model=list[FeedbackOut])
def list_feedback(
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """管理员查看全部反馈（新的在前）"""
    rows = (
        db.query(Feedback)
        .order_by(Feedback.created_at.desc(), Feedback.id.desc())
        .all()
    )
    return rows


@router.patch("/{feedback_id}/status")
def update_feedback_status(
    feedback_id: int,
    data: UpdateFeedbackStatusRequest,
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """管理员把反馈标记为已处理 / 恢复待处理"""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if feedback is None:
        raise HTTPException(status_code=404, detail="反馈不存在")

    feedback.status = data.status
    db.commit()

    return {
        "message": "已标记为已处理" if data.status == "done" else "已恢复为待处理",
        "feedback_id": feedback.id,
        "status": feedback.status,
    }


@router.delete("/{feedback_id}")
def delete_feedback(
    feedback_id: int,
    current_admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """管理员删除一条反馈"""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if feedback is None:
        raise HTTPException(status_code=404, detail="反馈不存在")

    db.delete(feedback)
    db.commit()

    return {"message": "反馈已删除", "feedback_id": feedback_id}
