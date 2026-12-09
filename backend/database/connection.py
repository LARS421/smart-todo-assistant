
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# backend/ 目录（database/ 的上一级）
BACKEND_DIR = Path(__file__).resolve().parent.parent

# 若存在 backend/.env，自动加载其中的环境变量（DATABASE_URL 等）
load_dotenv(BACKEND_DIR / ".env")

# 本地 SQLite 兜底路径
DATABASE_PATH = Path(__file__).resolve().parent / "todo.db"
DEFAULT_SQLITE_URL = f"sqlite:///{DATABASE_PATH}"


def _normalize_database_url(raw_url: str) -> str:
    """把常见的 Postgres 连接串统一成 SQLAlchemy + psycopg 的写法"""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


_raw_env_url = os.getenv("DATABASE_URL", "").strip()

if _raw_env_url:
    DATABASE_URL = _normalize_database_url(_raw_env_url)
else:
    DATABASE_URL = DEFAULT_SQLITE_URL

IS_SQLITE = DATABASE_URL.startswith("sqlite")

engine_options: dict = {"pool_pre_ping": True}
if IS_SQLITE:
    # SQLite 需要允许跨线程访问，远程数据库不需要这个参数
    engine_options["connect_args"] = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, **engine_options)

if IS_SQLITE:
    # SQLite 默认不启用外键约束，必须在每个连接上显式开启，
    # 否则删除父记录时不会拦截，容易留下孤儿数据。
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


# 创建数据库会话工厂
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


# 所有数据模型的基类
class Base(DeclarativeBase):
    pass


# 获取数据库会话
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def database_summary() -> str:
    """用于启动日志：不打印密码，只说明当前用的是哪种数据库"""
    if IS_SQLITE:
        return f"本地 SQLite：{DATABASE_PATH}"
    safe_url = DATABASE_URL.split("@")[-1]
    return f"远程数据库：{safe_url}"
