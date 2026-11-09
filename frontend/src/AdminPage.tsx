
import { useEffect, useState } from 'react'
import {
  apiAdminDeleteFeedback,
  apiAdminDeleteUser,
  apiAdminListFeedback,
  apiAdminListUsers,
  apiAdminResetPassword,
  apiAdminSetFeedbackStatus,
  apiAdminSetStatus,
  type AdminUser,
  type FeedbackItem,
} from './api'

interface AdminPageProps {
  onBack?: () => void
}

const ADMIN_CSS = `
.adm-wrap { max-width: 1120px; margin: 0 auto; padding: 22px 24px 64px; box-sizing: border-box; }
.adm-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.adm-title { font-size: 17px; font-weight: 600; color: #1c2333; margin: 0; }
.adm-sub { font-size: 12.5px; color: #8a93a8; margin: 4px 0 0; }
.adm-tabs { display: flex; gap: 6px; padding: 5px; background: #f3f4fa; border-radius: 12px; margin-bottom: 14px; }
.adm-tab {
  flex: 1; border: none; background: transparent; cursor: pointer;
  padding: 9px 0; border-radius: 9px; font-size: 13.5px; font-weight: 600; color: #7a8397;
  transition: all 0.16s ease;
}
.adm-tab-active { background: #fff; color: #4f46e5; box-shadow: 0 2px 8px rgba(79, 70, 229, 0.16); }
.adm-table-wrap { overflow-x: auto; }
.adm-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.adm-table thead th {
  text-align: left; font-weight: 600; font-size: 12px; color: #6b7280;
  padding: 10px 12px; border-bottom: 1px solid #eceef5; white-space: nowrap;
}
.adm-table tbody td { padding: 12px; border-bottom: 1px solid #f2f4f9; color: #4b5565; vertical-align: middle; }
.adm-table tbody tr:hover { background: #fbfbfe; }
.adm-name { font-weight: 600; color: #1c2333; }
.adm-role-admin { background: #eef0ff; color: #4f46e5; }
.adm-role-user { background: #f4f5fa; color: #6b7280; }
.adm-on { background: #ecfdf5; color: #047857; }
.adm-off { background: #fef2f2; color: #dc2626; }
.adm-actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.adm-fb { display: flex; flex-direction: column; gap: 10px; }
.adm-fb-item { border: 1px solid #eceef5; border-radius: 12px; padding: 13px 14px; background: #fff; }
.adm-fb-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.adm-fb-user { font-weight: 600; font-size: 13px; color: #1c2333; }
.adm-fb-time { font-size: 11.5px; color: #98a1b3; }
.adm-fb-body { margin: 9px 0 0; font-size: 13px; color: #4b5565; line-height: 1.7; white-space: pre-wrap; word-break: break-word; }
.adm-fb-actions { margin-top: 11px; display: flex; gap: 6px; justify-content: flex-end; }
.adm-pending { background: #fff7ed; color: #c2410c; }
.adm-done { background: #ecfdf5; color: #047857; }
@media (max-width: 980px) { .adm-wrap { padding: 16px 14px 48px; } }
`

export default function AdminPage({ onBack }: AdminPageProps) {
  const [tab, setTab] = useState<'users' | 'feedback'>('users')

  const [users, setUsers] = useState<AdminUser[]>([])
  const [usersLoading, setUsersLoading] = useState(true)

  const [feedback, setFeedback] = useState<FeedbackItem[]>([])
  const [feedbackLoading, setFeedbackLoading] = useState(true)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string>('')

  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null)
  const [newPassword, setNewPassword] = useState('')

  async function loadUsers() {
    try {
      setUsers(await apiAdminListUsers())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户列表失败')
    } finally {
      setUsersLoading(false)
    }
  }

  async function loadFeedback() {
    try {
      setFeedback(await apiAdminListFeedback())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载反馈失败')
    } finally {
      setFeedbackLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers()
      void loadFeedback()
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  function clearNotice() {
    setError('')
    setMessage('')
  }

  async function handleToggleStatus(user: AdminUser) {
    clearNotice()
    setBusy(`user-status-${user.id}`)
    try {
      await apiAdminSetStatus(user.id, !user.is_active)
      setMessage(user.is_active ? `已禁用 ${user.username}` : `已启用 ${user.username}`)
      await loadUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy('')
    }
  }

  async function handleDeleteUser(user: AdminUser) {
    const ok = window.confirm(
      `确定删除用户「${user.username}」吗？\n该用户的任务、日程、空闲时间、提醒、通知、反馈会全部删除，且无法恢复。`
    )
    if (!ok) return

    clearNotice()
    setBusy(`user-del-${user.id}`)
    try {
      await apiAdminDeleteUser(user.id)
      setMessage(`已删除用户 ${user.username}`)
      await loadUsers()
      await loadFeedback()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setBusy('')
    }
  }

  async function handleResetPassword() {
    if (!resetTarget) return
    if (newPassword.length < 6) {
      setError('新密码至少 6 位')
      return
    }
    clearNotice()
    setBusy(`user-pwd-${resetTarget.id}`)
    try {
      await apiAdminResetPassword(resetTarget.id, newPassword)
      setMessage(`已重置 ${resetTarget.username} 的密码，该用户需要重新登录`)
      setResetTarget(null)
      setNewPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败')
    } finally {
      setBusy('')
    }
  }

  async function handleFeedbackStatus(item: FeedbackItem) {
    clearNotice()
    setBusy(`fb-status-${item.id}`)
    try {
      const next = item.status === 'done' ? 'pending' : 'done'
      await apiAdminSetFeedbackStatus(item.id, next)
      await loadFeedback()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy('')
    }
  }

  async function handleDeleteFeedback(item: FeedbackItem) {
    const ok = window.confirm(`确定删除 ${item.username} 的这条反馈吗？`)
    if (!ok) return

    clearNotice()
    setBusy(`fb-del-${item.id}`)
    try {
      await apiAdminDeleteFeedback(item.id)
      setMessage('反馈已删除')
      await loadFeedback()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setBusy('')
    }
  }

  const pendingCount = feedback.filter(f => f.status !== 'done').length

  return (
    <div className="adm-wrap">
      <style>{ADMIN_CSS}</style>

      <div className="adm-head">
        {onBack && (
          <button type="button" className="app-btn app-btn-sm" onClick={onBack}>
            ← 返回
          </button>
        )}
        <div>
          <h1 className="adm-title">管理员后台</h1>
          <p className="adm-sub">
            共 {users.length} 个账号 · {pendingCount} 条待处理反馈
          </p>
        </div>
      </div>

      {error && <div className="app-alert app-alert-error" style={{ marginBottom: 12 }}>{error}</div>}
      {message && <div className="app-alert app-alert-ok" style={{ marginBottom: 12 }}>{message}</div>}

      <div className="adm-tabs">
        <button
          type="button"
          className={tab === 'users' ? 'adm-tab adm-tab-active' : 'adm-tab'}
          onClick={() => setTab('users')}
        >
          用户管理（{users.length}）
        </button>
        <button
          type="button"
          className={tab === 'feedback' ? 'adm-tab adm-tab-active' : 'adm-tab'}
          onClick={() => setTab('feedback')}
        >
          使用反馈（{pendingCount} 待处理）
        </button>
      </div>

      {tab === 'users' && (
        <section className="app-card">
          {usersLoading ? (
            <p className="app-empty">正在加载用户列表…</p>
          ) : users.length === 0 ? (
            <p className="app-empty">还没有任何用户</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>用户</th>
                    <th>邮箱</th>
                    <th>角色</th>
                    <th>状态</th>
                    <th>注册时间</th>
                    <th style={{ textAlign: 'right' }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="adm-name">{user.username}</div>
                        <div style={{ fontSize: 11.5, color: '#98a1b3' }}>#{user.id}</div>
                      </td>
                      <td>{user.email}</td>
                      <td>
                        <span className={user.is_admin ? 'app-chip adm-role-admin' : 'app-chip adm-role-user'}>
                          {user.is_admin ? '管理员' : '普通用户'}
                        </span>
                      </td>
                      <td>
                        <span className={user.is_active ? 'app-chip adm-on' : 'app-chip adm-off'}>
                          {user.is_active ? '启用中' : '已禁用'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {new Date(user.created_at).toLocaleString('zh-CN', { hour12: false })}
                      </td>
                      <td>
                        <div className="adm-actions">
                          {user.is_admin ? (
                            <span style={{ fontSize: 11.5, color: '#98a1b3' }}>管理员不可操作</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                className={user.is_active ? 'app-btn app-btn-sm app-btn-danger' : 'app-btn app-btn-sm'}
                                disabled={busy === `user-status-${user.id}`}
                                onClick={() => handleToggleStatus(user)}
                              >
                                {user.is_active ? '禁用' : '启用'}
                              </button>
                              <button
                                type="button"
                                className="app-btn app-btn-sm"
                                disabled={busy === `user-pwd-${user.id}`}
                                onClick={() => { setResetTarget(user); setNewPassword(''); clearNotice() }}
                              >
                                重置密码
                              </button>
                              <button
                                type="button"
                                className="app-btn app-btn-sm app-btn-danger"
                                disabled={busy === `user-del-${user.id}`}
                                onClick={() => handleDeleteUser(user)}
                              >
                                删除
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'feedback' && (
        <section className="app-card">
          {feedbackLoading ? (
            <p className="app-empty">正在加载反馈…</p>
          ) : feedback.length === 0 ? (
            <p className="app-empty">还没有收到使用反馈</p>
          ) : (
            <div className="adm-fb">
              {feedback.map((item) => (
                <div className="adm-fb-item" key={item.id}>
                  <div className="adm-fb-head">
                    <span className="adm-fb-user">{item.username}</span>
                    <span className={item.status === 'done' ? 'app-chip adm-done' : 'app-chip adm-pending'}>
                      {item.status === 'done' ? '已处理' : '待处理'}
                    </span>
                    <span className="adm-fb-time">
                      {new Date(item.created_at).toLocaleString('zh-CN', { hour12: false })}
                    </span>
                  </div>
                  <p className="adm-fb-body">{item.content}</p>
                  <div className="adm-fb-actions">
                    <button
                      type="button"
                      className="app-btn app-btn-sm"
                      disabled={busy === `fb-status-${item.id}`}
                      onClick={() => handleFeedbackStatus(item)}
                    >
                      {item.status === 'done' ? '恢复待处理' : '标记已处理'}
                    </button>
                    <button
                      type="button"
                      className="app-btn app-btn-sm app-btn-danger"
                      disabled={busy === `fb-del-${item.id}`}
                      onClick={() => handleDeleteFeedback(item)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {resetTarget && (
        <div className="app-modal-mask" onClick={() => setResetTarget(null)}>
          <div className="app-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="app-modal-title">重置密码</h3>
            <p className="app-modal-sub">
              用户：{resetTarget.username}（重置后该用户原有登录会全部失效）
            </p>
            <input
              className="app-input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="请输入新密码（至少 6 位）"
            />
            <div className="app-modal-actions" style={{ marginTop: 16 }}>
              <button type="button" className="app-btn" onClick={() => setResetTarget(null)}>
                取消
              </button>
              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={busy === `user-pwd-${resetTarget.id}`}
                onClick={handleResetPassword}
              >
                确认重置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
