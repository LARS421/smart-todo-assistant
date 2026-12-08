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
            # 先取该任务的所有提醒记录，用来判断「是否已发过逾期通知」。
            # 注意：不能只查 overdue_reminded==False 的记录——那样发完后
            # 下一轮又会查不到、误以为没有记录而重复新建并发送。
            task_reminders = db.query(Reminder).filter(
                Reminder.task_id == task.id,
            ).all()

            # 任意一条标记过已发，就说明这个任务的逾期通知已经发过了，直接跳过
            if any(r.overdue_reminded for r in task_reminders):
                continue

            # 没发过：优先复用已有的提醒记录承载通知；
            # 完全没设提醒的任务才补一条（remind_at 取截止时间，状态 sent）。
            if task_reminders:
                reminder = task_reminders[0]
            else:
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
