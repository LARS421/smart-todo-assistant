
const TOKEN_KEY = 'todo_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

export interface UserInfo {
  id: number
  username: string
  email: string
  is_admin: boolean
  is_active: boolean
  created_at: string
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {})
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(path, { ...options, headers })

  if (response.status === 401) {
    setToken(null)
    window.dispatchEvent(new CustomEvent('auth:expired'))
    throw new Error('登录已过期，请重新登录')
  }

  if (!response.ok) {
    let detail = '请求失败'
    try {
      const data = await response.json()
      if (data && typeof data.detail === 'string') {
        detail = data.detail
      } else if (data && Array.isArray(data.detail)) {
        // FastAPI 校验错误是数组，拼成“字段: 说明”更好读
        detail = data.detail
          .map((item: { loc?: unknown[]; msg?: string }) => {
            const field = Array.isArray(item.loc) ? item.loc.slice(-1)[0] : ''
            return field ? `${field}: ${item.msg || '格式不正确'}` : (item.msg || '格式不正确')
          })
          .join('；')
      }
    } catch {
      // 忽略解析失败
    }
    throw new Error(detail)
  }

  return response.json() as Promise<T>
}

/* ---------------- 认证 ---------------- */

export function apiRegister(
  username: string,
  email: string,
  password: string,
  isAdmin: boolean,
): Promise<UserInfo> {
  return request<UserInfo>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, email, password, is_admin: isAdmin }),
  })
}

export interface LoginResult {
  access_token: string
  token_type: string
  expires_in: number
  user: UserInfo
}

export function apiLogin(username: string, password: string): Promise<LoginResult> {
  return request<LoginResult>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function apiLoginAdmin(username: string, password: string): Promise<LoginResult> {
  return request<LoginResult>('/api/auth/login/admin', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function apiChangePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
  return request<{ message: string }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
}

export function apiLogout(): Promise<{ message: string }> {
  return request<{ message: string }>('/api/auth/logout', { method: 'POST' })
}

export function apiMe(): Promise<UserInfo> {
  return request<UserInfo>('/api/auth/me')
}

/* ---------------- 使用反馈 ---------------- */

export function apiSubmitFeedback(content: string): Promise<void> {
  return request<void>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ content }),
  })
}

export interface FeedbackItem {
  id: number
  user_id: number
  username: string
  content: string
  status: string
  created_at: string
}

export function apiAdminListFeedback(): Promise<FeedbackItem[]> {
  return request<FeedbackItem[]>('/api/feedback')
}

export function apiAdminSetFeedbackStatus(feedbackId: number, status: 'pending' | 'done'): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/feedback/${feedbackId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function apiAdminDeleteFeedback(feedbackId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/feedback/${feedbackId}`, {
    method: 'DELETE',
  })
}

/* ---------------- 管理员：用户管理 ---------------- */

export interface AdminUser {
  id: number
  username: string
  email: string
  is_admin: boolean
  is_active: boolean
  created_at: string
  task_count: number
  schedule_count: number
  time_slot_count: number
  notification_count: number
}

export function apiAdminListUsers(): Promise<AdminUser[]> {
  return request<AdminUser[]>('/api/admin/users')
}

export function apiAdminSetStatus(userId: number, isActive: boolean): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive }),
  })
}

export function apiAdminResetPassword(userId: number, password: string): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/users/${userId}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function apiAdminDeleteUser(userId: number): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/admin/users/${userId}`, {
    method: 'DELETE',
  })
}
