
import { useState } from 'react'
import {
  apiLogin,
  apiLoginAdmin,
  apiRegister,
  setToken,
} from './api'

interface AuthPageProps {
  onAuth: () => void
}

const AUTH_CSS = `
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
  box-sizing: border-box;
  background:
    radial-gradient(1100px 520px at 50% -8%, #eceffd 0%, rgba(236,239,253,0) 62%),
    radial-gradient(700px 420px at 100% 100%, #f3ecfd 0%, rgba(243,236,253,0) 60%),
    #fafbff;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.auth-card {
  width: 100%;
  max-width: 420px;
  background: #ffffff;
  border: 1px solid #eceef5;
  border-radius: 20px;
  padding: 30px 28px 26px;
  box-sizing: border-box;
  box-shadow: 0 26px 60px -28px rgba(28, 35, 51, 0.22), 0 2px 10px rgba(28, 35, 51, 0.05);
  text-align: left;
}
.auth-head { text-align: center; margin-bottom: 20px; }
.auth-logo {
  width: 46px; height: 46px; margin: 0 auto 13px;
  border-radius: 13px;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: #fff; font-size: 20px; font-weight: 600;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 10px 22px -10px rgba(99, 102, 241, 0.85);
}
.auth-title { font-size: 21px; font-weight: 600; color: #1c2333; margin: 0; line-height: 1.45; letter-spacing: 0; }
.auth-sub { font-size: 12.5px; color: #8a93a8; margin: 6px 0 0; }
.auth-tabs {
  display: flex; gap: 5px; padding: 5px;
  background: #f3f4fa; border-radius: 12px; margin-bottom: 18px;
}
.auth-tab {
  flex: 1; border: none; background: transparent; cursor: pointer;
  padding: 9px 0; border-radius: 9px;
  font-size: 13.5px; font-weight: 600; color: #7a8397;
  transition: all 0.16s ease;
}
.auth-tab-active { background: #ffffff; color: #4f46e5; box-shadow: 0 2px 8px rgba(79, 70, 229, 0.16); }
.auth-field { margin-bottom: 13px; }
.auth-label { display: block; font-size: 12.5px; font-weight: 600; color: #4b5565; margin-bottom: 6px; }
.auth-input {
  width: 100%; box-sizing: border-box;
  height: 44px; padding: 0 13px;
  border: 1px solid #e4e7f0; border-radius: 11px;
  font-size: 14px; color: #1c2333; background: #fbfbfe;
  outline: none; transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.auth-input:focus { border-color: #8b8cf0; background: #fff; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12); }
.auth-role { display: flex; gap: 8px; }
.auth-role-item {
  flex: 1; cursor: pointer; padding: 11px 10px; text-align: left;
  border: 1px solid #e4e7f0; border-radius: 11px; background: #fbfbfe;
  transition: all 0.16s ease;
}
.auth-role-item strong { display: block; font-size: 13.5px; color: #1c2333; font-weight: 600; }
.auth-role-item span { font-size: 11.5px; color: #8a93a8; }
.auth-role-active { border-color: #6366f1; background: #f2f2ff; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1); }
.auth-role-active strong { color: #4f46e5; }
.auth-submit {
  width: 100%; height: 46px; margin-top: 6px;
  border: none; border-radius: 12px; cursor: pointer;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: #fff; font-size: 15px; font-weight: 600;
  box-shadow: 0 12px 26px -12px rgba(99, 102, 241, 0.9);
  transition: transform 0.12s ease, opacity 0.12s ease;
}
.auth-submit:hover { transform: translateY(-1px); }
.auth-submit:disabled { opacity: 0.62; cursor: not-allowed; transform: none; }
.auth-error {
  margin-top: 12px; padding: 10px 12px;
  background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px;
  color: #dc2626; font-size: 12.5px; line-height: 1.55;
}
.auth-handle { margin-top: 16px; text-align: center; font-size: 12.5px; color: #8a93a8; }
.auth-link {
  border: none; background: none; cursor: pointer;
  color: #4f46e5; font-size: 12.5px; font-weight: 600; padding: 0 2px;
}
.auth-hint {
  margin: 14px 0 0; padding: 10px 12px;
  background: #f8f9fc; border-radius: 10px;
  font-size: 11.5px; color: #8a93a8; line-height: 1.65;
}
`

export default function AuthPage({ onAuth }: AuthPageProps) {
  // 登录身份：普通用户 / 管理员
  const [role, setRole] = useState<'user' | 'admin'>('user')
  // 当前是登录还是注册
  const [mode, setMode] = useState<'login' | 'register'>('login')

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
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
    if (password.length < 6) {
      setError('密码至少 6 位')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        const result = role === 'admin'
          ? await apiLoginAdmin(username.trim(), password)
          : await apiLogin(username.trim(), password)
        setToken(result.access_token)
        onAuth()
        return
      }

      // 注册：两次密码要一致
      if (confirm !== password) {
        setError('两次输入的密码不一致')
        return
      }
      await apiRegister(username.trim(), email.trim(), password, role === 'admin')
      // 注册成功后直接登录
      const result = role === 'admin'
        ? await apiLoginAdmin(username.trim(), password)
        : await apiLogin(username.trim(), password)
      setToken(result.access_token)
      onAuth()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请稍后再试')
    } finally {
      setSubmitting(false)
    }
  }

  function switchMode(next: 'login' | 'register') {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
  }

  return (
    <div className="auth-page">
      <style>{AUTH_CSS}</style>

      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-head">
          <div className="auth-logo">记</div>
          <h1 className="auth-title">智能待办与日程助手</h1>
          <p className="auth-sub">
            {mode === 'login' ? '选择身份进入系统' : '创建你的账号'}
          </p>
        </div>

        {/* 用户 / 管理员 两个登录入口 */}
        <div className="auth-tabs">
          <button
            type="button"
            className={role === 'user' ? 'auth-tab auth-tab-active' : 'auth-tab'}
            onClick={() => { setRole('user'); setError('') }}
          >
            用户登录
          </button>
          <button
            type="button"
            className={role === 'admin' ? 'auth-tab auth-tab-active' : 'auth-tab'}
            onClick={() => { setRole('admin'); setError('') }}
          >
            管理员登录
          </button>
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="auth-username">用户名</label>
          <input
            id="auth-username"
            className="auth-input"
            value={username}
            autoComplete="username"
            placeholder={role === 'admin' ? '管理员用户名' : '请输入用户名'}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        {mode === 'register' && (
          <div className="auth-field">
            <label className="auth-label" htmlFor="auth-email">邮箱</label>
            <input
              id="auth-email"
              className="auth-input"
              value={email}
              autoComplete="email"
              placeholder="you@example.com"
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        )}

        <div className="auth-field">
          <label className="auth-label" htmlFor="auth-password">密码</label>
          <input
            id="auth-password"
            className="auth-input"
            type="password"
            value={password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder="至少 6 位"
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {mode === 'register' && (
          <div className="auth-field">
            <label className="auth-label" htmlFor="auth-confirm">确认密码</label>
            <input
              id="auth-confirm"
              className="auth-input"
              type="password"
              value={confirm}
              autoComplete="new-password"
              placeholder="再输入一次密码"
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        )}

        {mode === 'register' && (
          <div className="auth-field">
            <span className="auth-label">注册身份</span>
            <div className="auth-role">
              <div
                className={role === 'user' ? 'auth-role-item auth-role-active' : 'auth-role-item'}
                onClick={() => setRole('user')}
                role="button"
                tabIndex={0}
              >
                <strong>普通用户</strong>
                <span>管理自己的任务与日程</span>
              </div>
              <div
                className={role === 'admin' ? 'auth-role-item auth-role-active' : 'auth-role-item'}
                onClick={() => setRole('admin')}
                role="button"
                tabIndex={0}
              >
                <strong>管理员</strong>
                <span>管理用户与反馈</span>
              </div>
            </div>
          </div>
        )}

        <button className="auth-submit" type="submit" disabled={submitting}>
          {submitting
            ? '请稍候…'
            : mode === 'login'
              ? (role === 'admin' ? '进入管理员后台' : '登录')
              : '注册并登录'}
        </button>

        {error && <div className="auth-error">{error}</div>}

        <p className="auth-handle">
          {mode === 'login' ? (
            <>
              还没有账号？
              <button type="button" className="auth-link" onClick={() => switchMode('register')}>
                立即注册
              </button>
            </>
          ) : (
            <>
              已有账号？
              <button type="button" className="auth-link" onClick={() => switchMode('login')}>
                返回登录
              </button>
            </>
          )}
        </p>

        <p className="auth-hint">
          用户与管理员分开登录：管理员账号在「用户登录」会被拒绝，普通账号在「管理员登录」也会被拒绝。
        </p>
      </form>
    </div>
  )
}
