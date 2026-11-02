
from fastapi import FastAPI
from database.connection import Base, engine
from routers.task import router as task_router
from routers.schedule import router as schedule_router
from routers.time_slot import router as time_slot_router
import models

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="智能待办与日程助手",
    description="智能任务管理与日程规划系统",
    version="1.0.0"
)

app.include_router(task_router)
app.include_router(schedule_router)
app.include_router(time_slot_router)

@app.get("/")
def read_root():
    return {
        "message": "智能待办与日程助手后端启动成功！"
    }


@app.get("/health")
def health_check():
    return {
        "status": "ok"
    }
