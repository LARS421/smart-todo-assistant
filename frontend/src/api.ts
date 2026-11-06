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
      }
    } catch {
      // 忽略解析失败
    }
    throw new Error(detail)
  }

  return response.json() as Promise<T>
}

export function apiRegister(username: string, email: string, password: string): Promise<UserInfo> {
  return request<UserInfo>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, email, password }),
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

export function apiLogout(): Promise<{ message: string }> {
  return request<{ message: string }>('/api/auth/logout', { method: 'POST' })
}

export function apiMe(): Promise<UserInfo> {
  return request<UserInfo>('/api/auth/me')
}
