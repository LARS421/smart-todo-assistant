import { useState } from 'react'
import { apiLogin, apiRegister, setToken } from './api'

interface AuthPageProps {
  onAuth: () => void
}

const AUTH_CSS = `
.auth-wrap {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  background:
    radial-gradient(1100px 520px at 50% -8%, #eceffd 0%, rgba(236,239,253,0) 62%),
    radial-gradient(700px 420px at 100% 100%, #f3ecfd 0%, rgba(243,236,253,0) 60%),
    #fafbff;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.auth-card {
  width: 100%;
  max-width: 400px;
  background: #ffffff;
  border: 1px solid #eceef5;
  border-radius: 20px;
  padding: 34px 32px 30px;
  box-sizing: border-box;
  box-shadow: 0 26px 60px -28px rgba(28, 35, 51, 0.22), 0 2px 10px rgba(28, 35, 51, 0.05);
  text-align: left;
}
.auth-head { text-align: center; margin-bottom: 22px; }
.auth-logo {
  width: 44px; height: 44px; margin: 0 auto 14px;
  border-radius: 13px;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: #fff; font-size: 18px; font-weight: 600;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 10px 22px -10px rgba(99, 102, 241, 0.85);
  letter-spacing: 0;
}
.auth-title {
  font-size: 22px; line-height: 1.4; font-weight: 600;
  color: #1c2333; margin: 0; letter-spacing: 0;
}
.auth-sub { font-size: 13px; color: #8a93a8; margin: 7px 0 0; line-height: 1.55; }
.auth-tabs {
  display: flex; gap: 4px; padding: 4px;
  background: #f1f3f9; border-radius: 12px; margin-bottom: 20px;
}
.auth-tab {
  flex: 1; height: 38px; border: 0; border-radius: 9px;
  background: transparent; color: #6b7280;
  font-size: 14px; font-weight: 500; font-family: inherit;
  cursor: pointer; transition: background 0.18s, color 0.18s, box-shadow 0.18s;
}
.auth-tab.active {
  background: #fff; color: #4f46e5; font-weight: 600;
  box-shadow: 0 1px 4px rgba(28, 35, 51, 0.12);
}
.auth-field { display: block; margin-bottom: 16px; text-align: left; }
.auth-field > span {
  display: block; font-size: 13px; font-weight: 500;
  color: #5b657a; margin-bottom: 7px; letter-spacing: 0;
}
.auth-input {
  display: block; width: 100%; height: 44px;
  padding: 0 13px; box-sizing: border-box;
  font-size: 14px; font-family: inherit; color: #1c2333;
  background: #fff; border: 1px solid #e2e6f0; border-radius: 11px;
  outline: none;
  transition: border-color 0.18s, box-shadow 0.18s;
}
.auth-input::placeholder { color: #aab1c2; }
.auth-input:focus { border-color: #8b8ff5; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.14); }
.auth-error {
  font-size: 13px; line-height: 1.5; color: #dc2626;
  background: #fef2f2; border: 1px solid #fecaca;
  border-radius: 10px; padding: 9px 12px; margin: 0 0 14px;
  text-align: left;
}
.auth-submit {
  width: 100%; height: 46px; margin-top: 4px;
  border: 0; border-radius: 11px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff; font-size: 15px; font-weight: 600; font-family: inherit;
  cursor: pointer; letter-spacing: 0.5px;
  box-shadow: 0 14px 26px -14px rgba(99, 102, 241, 0.9);
  transition: filter 0.18s, transform 0.06s;
}
.auth-submit:hover { filter: brightness(1.07); }
.auth-submit:active { transform: translateY(1px); }
.auth-submit:disabled { opacity: 0.62; cursor: not-allowed; filter: none; }
`

export default function AuthPage({ onAuth }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) {
      setError('请填写用户名和密码')
      return
    }
    if (mode === 'register' && !email.trim()) {
      setError('请填写邮箱')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'register') {
        await apiRegister(username.trim(), email.trim(), password)
        // 注册成功后自动登录
        const res = await apiLogin(username.trim(), password)
        setToken(res.access_token)
      } else {
        const res = await apiLogin(username.trim(), password)
        setToken(res.access_token)
      }
      onAuth()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-wrap">
      <style>{AUTH_CSS}</style>

      <div className="auth-card">
        <div className="auth-head">
          <div className="auth-logo">记</div>
          <h1 className="auth-title">智能待办与日程助手</h1>
          <p className="auth-sub">登录后管理你的任务、日程与空闲时间</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => { setMode('login'); setError('') }}
          >
            登录
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => { setMode('register'); setError('') }}
          >
            注册
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>邮箱</span>
              <input
                className="auth-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="请输入邮箱"
              />
            </label>
          )}

          <label className="auth-field">
            <span>用户名</span>
            <input
              className="auth-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </label>

          <label className="auth-field">
            <span>密码</span>
            <input
              className="auth-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? '处理中…' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>
      </div>
    </div>
  )
}
