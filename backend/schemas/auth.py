
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class RegisterRequest(BaseModel):
    """注册请求"""

    username: str = Field(
        ...,
        min_length=3,
        max_length=50,
        description="用户名"
    )

    email: str = Field(
        ...,
        max_length=100,
        description="邮箱"
    )

    password: str = Field(
        ...,
        min_length=6,
        max_length=128,
        description="密码"
    )

    is_admin: bool = Field(
        default=False,
        description="注册身份：true=管理员，false=普通用户"
    )

    @field_validator("username")
    @classmethod
    def strip_username(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("用户名不能为空")
        return v

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v:
            raise ValueError("邮箱格式不正确")
        return v


class LoginRequest(BaseModel):
    """登录请求"""

    username: str = Field(..., description="用户名")
    password: str = Field(..., description="密码")


class ChangePasswordRequest(BaseModel):
    """用户自助修改密码"""

    current_password: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="当前密码"
    )

    new_password: str = Field(
        ...,
        min_length=6,
        max_length=128,
        description="新密码"
    )


class UserOut(BaseModel):
    """用户信息返回"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    is_admin: bool = False
    is_active: bool = True
    created_at: datetime


class TokenResponse(BaseModel):
    """登录成功返回的 token"""

    access_token: str
    token_type: str = "bearer"
    expires_in: int = 0
    user: UserOut
