from datetime import datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from database.connection import SessionLocal
from models.reminder import Reminder
from models.notification import Notification
from models.task import Task
from utils.time_utils import BEIJING_TZ

_scheduler = AsyncIOScheduler()


def _now_naive_beijing() -> datetime:
    """和入库时对齐：naive 北京时间"""
    return datetime.now(BEIJING_TZ).replace(tzinfo=None)


def _scan_due_reminders():
    """每 30 秒跑一次：
    1. 到期提醒：pending 且 remind_at <= now → 写 Notification，置 reminder.status=sent
    2. 逾期提醒：任务未完成、due_date < now、还没发过逾期 → 写 Notification
    """
    db = SessionLocal()
    try:
        now = _now_naive_beijing()

        # 1. 到期提醒
        due_reminders = db.query(Reminder).filter(
            Reminder.status == "pending",
            Reminder.remind_at <= now,
        ).all()

        for r in due_reminders:
            # 原子更新：WHERE status='pending' 才改，避免并发重复发
            updated = db.query(Reminder).filter(
                Reminder.id == r.id,
                Reminder.status == "pending"
            ).update({"status": "sent"}, synchronize_session=False)

            if updated == 0:
                continue  # 别的进程已经发过了

            task = db.query(Task).filter(Task.id == r.task_id).first()
            if not task:
                continue

            db.add(Notification(
                user_id=task.user_id,
                reminder_id=r.id,
                content=f"【提醒】任务「{task.title}」到时间了",
                notification_type="due_soon",
                status="sent",
                sent_at=now,
            ))

        # 2. 逾期提醒
        overdue_tasks = db.query(Task).filter(
            Task.status != "completed",
            Task.due_date != None,  # noqa: E711
            Task.due_date < now,
        ).all()

        for task in overdue_tasks:
            # 复用提醒记录上的 overdue_reminded 作为去重标记
            reminder = db.query(Reminder).filter(
                Reminder.task_id == task.id,
                Reminder.overdue_reminded == False,  # noqa: E712
            ).first()

            # 没设提醒的任务没有 Reminder 记录，自动补一条用于去重和承载通知。
            # remind_at 取任务截止时间，状态直接置 sent（到期提醒已无意义），
            # overdue_reminded 置 True，下一轮扫描就不会重复发。
            if not reminder:
                reminder = Reminder(
                    task_id=task.id,
                    remind_at=task.due_date,
                    reminder_type="system",
                    status="sent",
                    overdue_reminded=True,
                )
                db.add(reminder)
                db.flush()  # 拿到自增 id，供 Notification.reminder_id 使用

            db.add(Notification(
                user_id=task.user_id,
                reminder_id=reminder.id,
                content=f"【逾期】任务「{task.title}」已超过截止时间",
                notification_type="overdue",
                status="sent",
                sent_at=now,
            ))
            reminder.overdue_reminded = True

        db.commit()
    finally:
        db.close()


def start_scheduler():
    if _scheduler.running:
        return
    _scheduler.add_job(
        _scan_due_reminders,
        IntervalTrigger(seconds=30),
        id="scan_due_reminders",
        replace_existing=True,
    )
    _scheduler.start()


def shutdown_scheduler():
    if _scheduler.running:
        _scheduler.shutdown(wait=False)
