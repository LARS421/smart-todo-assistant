from contextlib import asynccontextmanager
from fastapi import FastAPI

from database.connection import Base, engine, database_summary
from routers.auth import router as auth_router
from routers.admin import router as admin_router
from routers.feedback import router as feedback_router
from routers.task import router as task_router
from routers.schedule import router as schedule_router
from routers.time_slot import router as time_slot_router
from routers.reminder import router as reminder_router
from routers.notification import router as notification_router
from routers.smart_schedule import router as smart_schedule_router
from services.scheduler import start_scheduler, shutdown_scheduler
import models

Base.metadata.create_all(bind=engine)

# 启动时打印当前使用的数据库，便于确认是否连到了云端共享库
print(f"[数据库] 当前使用：{database_summary()}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    yield
    shutdown_scheduler()


app = FastAPI(
    title="智能待办与日程助手",
    description="智能任务管理与日程规划系统",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(feedback_router)
app.include_router(task_router)
app.include_router(schedule_router)
app.include_router(time_slot_router)
app.include_router(reminder_router)
app.include_router(notification_router)
app.include_router(smart_schedule_router)


@app.get("/")
def read_root():
    return {"message": "智能待办与日程助手后端启动成功！"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


if __name__ == "__main__":
    # 允许直接运行本文件启动服务（IDE 点运行按钮 / python main.py）
    import os
    import sys
    from pathlib import Path

    backend_dir = Path(__file__).resolve().parent
    os.chdir(backend_dir)
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
