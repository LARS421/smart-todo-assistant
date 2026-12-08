
import { useEffect, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import luxonPlugin from '@fullcalendar/luxon3'
import type { EventClickArg } from '@fullcalendar/core'
import { DateTime } from 'luxon'

import './App.css'
import AuthPage from './AuthPage'
import AdminPage from './AdminPage'
import {
  apiChangePassword,
  apiLogout,
  apiMe,
  apiSubmitFeedback,
  getToken,
  request,
  setToken,
  type UserInfo,
} from './api'

// 系统统一使用北京时间
const BEIJING_ZONE = 'Asia/Shanghai'

// 将后端时间解析为北京时间
function parseBeijingTime(value: string): DateTime {
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  const normalizedValue = hasTimezone ? value : `${value}+08:00`

  return DateTime.fromISO(normalizedValue, {
    setZone: true,
  }).setZone(BEIJING_ZONE)
}

// 转换为 datetime-local 输入框格式
function toBeijingInput(value: string): string {
  const dateTime = parseBeijingTime(value)

  if (!dateTime.isValid) {
    return ''
  }

  return dateTime.toFormat("yyyy-MM-dd'T'HH:mm")
}

// 将 datetime-local 转换为带北京时间时区的 ISO 字符串
function fromBeijingInput(value: string): string | null {
  if (!value) {
    return null
  }

  const dateTime = DateTime.fromFormat(
    value,
    "yyyy-MM-dd'T'HH:mm",
    { zone: BEIJING_ZONE },
  )

  if (!dateTime.isValid) {
    throw new Error('请输入有效的北京时间')
  }

  return dateTime.toISO({ suppressMilliseconds: true })
}

// 格式化北京时间
function formatBeijingTime(value: string): string {
  const dateTime = parseBeijingTime(value)

  if (!dateTime.isValid) {
    return '时间格式错误'
  }

  return dateTime.toFormat('yyyy-MM-dd HH:mm')
}

// 格式化日历时间
function formatCalendarTime(value: Date | null): string {
  if (!value) {
    return ''
  }

  return DateTime.fromJSDate(value)
    .setZone(BEIJING_ZONE)
    .toFormat('yyyy-MM-dd HH:mm')
}

interface Task {
  id: number
  title: string
  description: string | null
  priority: string
  status: string
  due_date: string | null
}

interface TaskParseResult {
  title: string
  priority: string
  due_date: string | null
}

interface TimeSlot {
  id: number
  user_id: number
  start_time: string
  end_time: string
}

interface Schedule {
  id: number
  task_id: number
  start_time: string
  end_time: string
  status: string
  created_at: string
}

interface Notification {
  id: number
  user_id: number
  content: string
  notification_type: string
  is_read: boolean
  sent_at: string | null
  created_at: string
}

const APP_CSS = `
.app-shell {
  min-height: 100vh;
  background: #f5f7fb;
  color: #1e293b;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI",
    "Microsoft YaHei", sans-serif;
  text-align: left;
}
.app-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 24px;
  background: rgba(255,255,255,0.96);
  border-bottom: 1px solid #e8edf5;
  backdrop-filter: blur(10px);
}
.app-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.app-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #3563e9;
  color: #fff;
  font-size: 16px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
.app-title {
  font-size: 17px;
  font-weight: 650;
  color: #1e293b;
  margin: 0;
}
.app-topbar-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
}
.app-user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px 4px 4px;
  background: #f1f5f9;
  border-radius: 999px;
  font-size: 13px;
  color: #475569;
}
.app-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
.app-icon-btn {
  position: relative;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  border: 1px solid #e2e8f0;
  background: #fff;
  font-size: 16px;
  cursor: pointer;
}
.app-icon-btn:hover {
  background: #f8fafc;
}
.app-badge {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: #ef4444;
  color: #fff;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.app-notify {
  position: absolute;
  top: 46px;
  right: 0;
  width: 320px;
  max-height: 380px;
  overflow: auto;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 6px;
  z-index: 30;
  box-shadow: 0 20px 45px rgba(15,23,42,0.15);
}
.app-notify-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
}
.app-notify-item {
  padding: 10px;
  border-radius: 9px;
  cursor: pointer;
}
.app-notify-item:hover {
  background: #f1f5f9;
}
.app-notify-item-unread {
  background: #eff6ff;
}
.app-notify-text {
  font-size: 13px;
  color: #1e293b;
  margin: 0;
  line-height: 1.5;
}
.app-notify-time {
  font-size: 11px;
  color: #94a3b8;
  margin: 5px 0 0;
}
.app-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  font-size: 13px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #475569;
  cursor: pointer;
  white-space: nowrap;
}
.app-btn:hover {
  background: #f8fafc;
}
.app-btn:disabled {
  opacity: .6;
  cursor: not-allowed;
}
.app-btn-primary {
  background: #3563e9;
  border-color: #3563e9;
  color: #fff;
}
.app-btn-primary:hover {
  background: #2852d6;
  border-color: #2852d6;
}
.app-btn-danger {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}
.app-btn-warn {
  background: #fffbeb;
  border-color: #fde68a;
  color: #b45309;
}
.app-btn-sm {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}
.app-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  padding: 20px;
  background: rgba(15,23,42,.4);
  display: flex;
  align-items: center;
  justify-content: center;
}
.app-modal {
  width: 100%;
  max-width: 400px;
  background: #fff;
  border-radius: 16px;
  padding: 22px;
  box-shadow: 0 25px 60px rgba(15,23,42,.2);
}
.app-modal-title {
  font-size: 16px;
  font-weight: 650;
  color: #1e293b;
  margin: 0 0 6px;
}
.app-modal-sub {
  font-size: 12.5px;
  color: #64748b;
  margin: 0 0 14px;
  line-height: 1.6;
}
.app-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.app-field {
  display: block;
  margin-bottom: 14px;
}
.app-label {
  display: block;
  font-size: 13px;
  color: #475569;
  margin-bottom: 6px;
}
.app-input {
  width: 100%;
  box-sizing: border-box;
  height: 40px;
  padding: 0 12px;
  font-size: 14px;
  color: #1e293b;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 9px;
}
.app-alert {
  font-size: 12.5px;
  line-height: 1.5;
  padding: 9px 12px;
  border-radius: 9px;
  margin-top: 12px;
}
.app-alert-error {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #dc2626;
}
.app-alert-ok {
  background: #ecfdf5;
  border: 1px solid #bbf7d0;
  color: #047857;
}
@media (max-width: 760px) {
  .app-topbar {
    padding: 10px 12px;
  }
  .app-title {
    font-size: 14px;
  }
  .app-user {
    display: none;
  }
}
`

function App() {
  // 登录态
  const [user, setUser] = useState<UserInfo | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  // 当前视图
  const [view, setView] = useState<'main' | 'admin'>('main')

  // 修改密码
  const [pwdOpen, setPwdOpen] = useState(false)
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdMsg, setPwdMsg] = useState('')
  const [pwdErr, setPwdErr] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)

  // 意见反馈
  const [fbOpen, setFbOpen] = useState(false)
  const [fbContent, setFbContent] = useState('')
  const [fbMsg, setFbMsg] = useState('')
  const [fbErr, setFbErr] = useState('')
  const [fbBusy, setFbBusy] = useState(false)

  // 业务数据
  const [tasks, setTasks] = useState<Task[]>([])
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [autoScheduling, setAutoScheduling] = useState(false)
  const [smartScheduling, setSmartScheduling] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // 通知
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [bellOpen, setBellOpen] = useState(false)

  // 提醒
  const [reminderTaskId, setReminderTaskId] = useState<number | null>(null)
  const [reminderTime, setReminderTime] = useState('')

  // 任务表单
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)

  // 自然语言解析
  const [naturalLanguageText, setNaturalLanguageText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [hasParsedTask, setHasParsedTask] = useState(false)

  // 空闲时间
  const [slotStart, setSlotStart] = useState('')
  const [slotEnd, setSlotEnd] = useState('')

  // 启动时恢复登录态
  useEffect(() => {
    let cancelled = false

    async function restore() {
      const token = getToken()

      if (!token) {
        if (!cancelled) {
          setAuthLoading(false)
        }
        return
      }

      try {
        const currentUser = await apiMe()

        if (!cancelled) {
          setUser(currentUser)
          if (currentUser.is_admin) {
            setView('admin')
          }
        }
      } catch {
        setToken(null)
      } finally {
        if (!cancelled) {
          setAuthLoading(false)
        }
      }
    }

    void restore()

    return () => {
      cancelled = true
    }
  }, [])

  // 登录过期时回到登录页
  useEffect(() => {
    const onExpired = () => {
      setUser(null)
      setView('main')
    }

    window.addEventListener('auth:expired', onExpired)

    return () => {
      window.removeEventListener('auth:expired', onExpired)
    }
  }, [])

  // 获取任务
  async function loadTasks() {
    try {
      const data = await request<Task[]>('/api/tasks/')
      setTasks(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取任务失败')
    }
  }

  // 获取日程
  async function loadSchedules() {
    try {
      const data = await request<Schedule[]>('/api/schedules/')
      setSchedules(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取日程失败')
    }
  }

  // 获取空闲时间
  async function loadTimeSlots() {
    try {
      const data = await request<TimeSlot[]>('/api/time-slots/')
      setTimeSlots(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取空闲时间失败')
    }
  }

  // 获取未读通知数
  async function loadUnreadCount() {
    try {
      const data = await request<{ count: number }>(
        '/api/notifications/unread-count',
      )
      setUnreadCount(data.count)
    } catch {
      // 通知失败不影响主流程
    }
  }

  // 获取通知列表
  async function loadNotifications() {
    try {
      const data = await request<Notification[]>('/api/notifications/')
      setNotifications(data)
    } catch {
      // 通知失败不影响主流程
    }
  }

  // 登录后加载数据
  useEffect(() => {
    if (!user || user.is_admin) {
      return
    }

    let ignore = false

    async function fetchInitialData() {
      setLoading(true)

      try {
        const [taskData, scheduleData, timeSlotData] = await Promise.all([
          request<Task[]>('/api/tasks/'),
          request<Schedule[]>('/api/schedules/'),
          request<TimeSlot[]>('/api/time-slots/'),
        ])

        if (!ignore) {
          setTasks(taskData)
          setSchedules(scheduleData)
          setTimeSlots(timeSlotData)
          setError('')
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : '加载数据失败')
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    void fetchInitialData()
    void loadUnreadCount()

    const timer = window.setInterval(() => {
      void loadUnreadCount()
    }, 15000)

    return () => {
      ignore = true
      window.clearInterval(timer)
    }
  }, [user])

  // 一键自动排程
  async function handleAutoSchedule() {
    setAutoScheduling(true)
    setError('')
    setMessage('')

    try {
      const data = await request<{ message: string }>(
        '/api/schedules/auto-generate',
        {
          method: 'POST',
          body: JSON.stringify({
            duration_minutes: 60,
          }),
        },
      )

      await loadSchedules()
      setMessage(data.message || '自动排程完成！')
    } catch (err) {
      setError(err instanceof Error ? err.message : '自动排程失败')
    } finally {
      setAutoScheduling(false)
    }
  }

  // 智能排期（成员B增量功能：偏好驱动 + 自动生成提醒）
  async function handleSmartSchedule() {
    setSmartScheduling(true)
    setError('')
    setMessage('')

    try {
      interface SmartResult {
        message: string
        work_window: string
        scheduled: { title: string; start: string; end: string }[]
        unscheduled: { title: string; reason: string }[]
        reminder_count: number
      }

      const data = await request<SmartResult>(
        '/api/smart-schedule/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            respect_work_hours: true,
            create_reminders: true,
            minutes_before: 15,
          }),
        },
      )

      await loadSchedules()
      const detail = data.scheduled.length
        ? `（工作时段 ${data.work_window}，${data.scheduled.length} 项已安排，自动生成 ${data.reminder_count} 条提醒）`
        : ''
      setMessage(
        (data.message || '智能排期完成！') +
          detail +
          (data.unscheduled.length
            ? `；${data.unscheduled.length} 项未能安排：${data.unscheduled
                .map((item) => item.title)
                .join('、')}`
            : ''),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : '智能排期失败')
    } finally {
      setSmartScheduling(false)
    }
  }

  // 添加空闲时间
  async function handleAddTimeSlot(
    e: React.FormEvent<HTMLFormElement>,
  ) {
    e.preventDefault()

    if (!slotStart || !slotEnd) {
      setError('请选择空闲时间的开始和结束时间')
      return
    }

    const start = DateTime.fromFormat(
      slotStart,
      "yyyy-MM-dd'T'HH:mm",
      { zone: BEIJING_ZONE },
    )

    const end = DateTime.fromFormat(
      slotEnd,
      "yyyy-MM-dd'T'HH:mm",
      { zone: BEIJING_ZONE },
    )

    if (!start.isValid || !end.isValid || start >= end) {
      setError('结束时间必须晚于开始时间')
      return
    }

    try {
      await request('/api/time-slots/', {
        method: 'POST',
        body: JSON.stringify({
          start_time: fromBeijingInput(slotStart),
          end_time: fromBeijingInput(slotEnd),
        }),
      })

      setSlotStart('')
      setSlotEnd('')
      setMessage('空闲时间添加成功！')
      setError('')
      await loadTimeSlots()
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加空闲时间失败')
    }
  }

  // 删除空闲时间
  async function handleDeleteTimeSlot(id: number) {
    try {
      await request(`/api/time-slots/${id}`, {
        method: 'DELETE',
      })

      setMessage('空闲时间删除成功！')
      setError('')
      await loadTimeSlots()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除空闲时间失败')
    }
  }

  // 自然语言解析任务
  async function handleParseTask() {
    if (!naturalLanguageText.trim()) {
      setError('请输入自然语言任务描述')
      return
    }

    setParsing(true)
    setError('')
    setMessage('')

    try {
      const data = await request<TaskParseResult>(
        '/api/tasks/parse',
        {
          method: 'POST',
          body: JSON.stringify({
            text: naturalLanguageText.trim(),
          }),
        },
      )

      // 将解析结果填入任务表单，不直接创建任务
      setEditingTaskId(null)
      setTitle(data.title)
      setDescription('')
      setPriority(data.priority)
      setDueDate(data.due_date ? toBeijingInput(data.due_date) : '')
      setHasParsedTask(true)

      setMessage('解析成功！请检查下方任务信息，确认无误后创建任务。')
    } catch (err) {
      setError(err instanceof Error ? err.message : '自然语言解析失败')
    } finally {
      setParsing(false)
    }
  }

  // 编辑任务
  function handleEdit(task: Task) {
    setEditingTaskId(task.id)
    setTitle(task.title)
    setDescription(task.description || '')
    setPriority(task.priority)
    setDueDate(task.due_date ? toBeijingInput(task.due_date) : '')
    setHasParsedTask(false)

    setError('')
    setMessage('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  // 取消编辑
  function handleCancelEdit() {
    setEditingTaskId(null)
    setTitle('')
    setDescription('')
    setPriority('medium')
    setDueDate('')
    setHasParsedTask(false)
    setError('')
    setMessage('')
  }

  // 创建或修改任务
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (!title.trim()) {
      setError('请输入任务标题')
      return
    }

    setSubmitting(true)
    setError('')
    setMessage('')

    try {
      const taskData = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        due_date: fromBeijingInput(dueDate),
        ...(editingTaskId === null ? { category_id: null } : {}),
      }

      await request(
        editingTaskId !== null
          ? `/api/tasks/${editingTaskId}`
          : '/api/tasks/',
        {
          method: editingTaskId !== null ? 'PUT' : 'POST',
          body: JSON.stringify(taskData),
        },
      )

      const wasEditing = editingTaskId !== null

      setTitle('')
      setDescription('')
      setPriority('medium')
      setDueDate('')
      setEditingTaskId(null)
      setHasParsedTask(false)
      setNaturalLanguageText('')

      setMessage(wasEditing ? '任务修改成功！' : '任务创建成功！')

      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  // 完成 / 恢复任务
  async function handleToggleComplete(task: Task) {
    const newStatus =
      task.status === 'completed' ? 'pending' : 'completed'

    try {
      await request(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
        }),
      })

      setMessage(
        newStatus === 'completed'
          ? '任务已完成！'
          : '任务已恢复为待完成！',
      )

      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改任务状态失败')
    }
  }

  // 删除任务
  async function handleDelete(taskId: number) {
    const confirmed = window.confirm('确定要删除这个任务吗？')

    if (!confirmed) {
      return
    }

    try {
      await request(`/api/tasks/${taskId}`, {
        method: 'DELETE',
      })

      setMessage('任务删除成功！')
      await loadTasks()
      await loadSchedules()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除任务失败')
    }
  }

  // 创建任务提醒
  async function handleCreateReminder(taskId: number) {
    if (!reminderTime) {
      setError('请选择提醒时间')
      return
    }

    try {
      await request('/api/reminders/', {
        method: 'POST',
        body: JSON.stringify({
          task_id: taskId,
          remind_at: fromBeijingInput(reminderTime),
          reminder_type: 'system',
        }),
      })

      setMessage('提醒设置成功！')
      setReminderTaskId(null)
      setReminderTime('')
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '设置提醒失败')
    }
  }

  // 标记单条通知已读
  async function markRead(id: number) {
    try {
      await request(`/api/notifications/${id}/read`, {
        method: 'POST',
      })

      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默处理
    }
  }

  // 全部通知已读
  async function markAllRead() {
    try {
      await request('/api/notifications/read-all', {
        method: 'POST',
      })

      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默处理
    }
  }

  // 清空已读通知
  async function clearReadNotifications() {
    if (!window.confirm('确定清空所有已读通知吗？此操作不可恢复。')) {
      return
    }
    try {
      await request('/api/notifications/read', {
        method: 'DELETE',
      })

      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默处理
    }
  }

  // 登出
  async function handleLogout() {
    try {
      await apiLogout()
    } catch {
      // 即使接口失败，也清除本地登录态
    }

    setToken(null)
    setUser(null)
    setView('main')
  }

  // 修改密码
  async function handleChangePassword() {
    setPwdErr('')
    setPwdMsg('')

    if (!oldPwd || !newPwd) {
      setPwdErr('请填写当前密码和新密码')
      return
    }

    if (newPwd.length < 6) {
      setPwdErr('新密码至少 6 位')
      return
    }

    if (newPwd !== confirmPwd) {
      setPwdErr('两次输入的新密码不一致')
      return
    }

    if (oldPwd === newPwd) {
      setPwdErr('新密码不能与当前密码相同')
      return
    }

    setPwdBusy(true)

    try {
      await apiChangePassword(oldPwd, newPwd)

      setPwdMsg('密码修改成功，其他设备上的登录已失效')
      setOldPwd('')
      setNewPwd('')
      setConfirmPwd('')
    } catch (err) {
      setPwdErr(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setPwdBusy(false)
    }
  }

  // 提交意见反馈
  async function handleSubmitFeedback() {
    setFbErr('')
    setFbMsg('')

    if (!fbContent.trim()) {
      setFbErr('请先写点内容')
      return
    }

    if (fbContent.trim().length > 1000) {
      setFbErr('反馈内容最多 1000 字')
      return
    }

    setFbBusy(true)

    try {
      await apiSubmitFeedback(fbContent.trim())

      setFbMsg('反馈已提交，管理员会尽快查看')
      setFbContent('')
    } catch (err) {
      setFbErr(err instanceof Error ? err.message : '提交失败')
    } finally {
      setFbBusy(false)
    }
  }

  // 日历事件
  const calendarEvents = schedules.map((schedule) => {
    const task = tasks.find((item) => item.id === schedule.task_id)

    return {
      id: String(schedule.id),
      title: task ? task.title : `任务 ${schedule.task_id}`,
      start: schedule.start_time,
      end: schedule.end_time,
      backgroundColor: '#3563e9',
      borderColor: '#3563e9',
      extendedProps: {
        taskId: schedule.task_id,
        status: schedule.status,
        description: task?.description || '暂无任务描述',
        priority: task?.priority || '未知',
      },
    }
  })

  // 点击日历事件
  function handleEventClick(info: EventClickArg) {
    const event = info.event
    const props = event.extendedProps

    window.alert(
      `任务：${event.title}\n` +
      `任务 ID：${props.taskId}\n` +
      `开始时间：${formatCalendarTime(event.start)}\n` +
      `结束时间：${formatCalendarTime(event.end)}\n` +
      `优先级：${props.priority}\n` +
      `状态：${props.status}\n` +
      `描述：${props.description}`,
    )
  }

  // 登录页加载中
  if (authLoading) {
    return (
      <div className="app-shell">
        <style>{APP_CSS}</style>
        <div style={{ padding: 40, textAlign: 'center' }}>
          正在加载...
        </div>
      </div>
    )
  }

  // 未登录
  if (!user) {
    return (
      <AuthPage
        onAuth={() => {
          void (async () => {
            try {
              const currentUser = await apiMe()
              setUser(currentUser)

              if (currentUser.is_admin) {
                setView('admin')
              } else {
                setView('main')
              }
            } catch {
              // 登录状态恢复失败时由认证流程处理
            }
          })()
        }}
      />
    )
  }

  const totalTasks = tasks.length
  const completedTasks = tasks.filter(
    (task) => task.status === 'completed',
  ).length
  const pendingTasks = tasks.filter(
    (task) => task.status !== 'completed',
  ).length

  const completionRate = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0

  // 管理员继续使用原有管理后台
  const isAdminView = user.is_admin || view === 'admin'

  return (
    <div className="app-shell">
      <style>{APP_CSS}</style>

      {/* 顶部用户栏 */}
      <header className="app-topbar">
        <div className="app-brand">
          <div className="app-logo">记</div>
          <h1 className="app-title">智能待办与日程助手</h1>
        </div>

        <div className="app-topbar-right">
          <div className="app-user">
            <span className="app-avatar">
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <span>{user.username}</span>
            {user.is_admin && <span>管理员</span>}
          </div>

          <button
            type="button"
            className="app-btn app-btn-sm"
            onClick={() => {
              setPwdOpen(true)
              setPwdMsg('')
              setPwdErr('')
            }}
          >
            修改密码
          </button>

          {!user.is_admin && (
            <>
              <button
                type="button"
                className="app-btn app-btn-sm"
                onClick={() => {
                  setFbOpen(true)
                  setFbMsg('')
                  setFbErr('')
                }}
              >
                意见反馈
              </button>

              <button
                type="button"
                className="app-icon-btn"
                onClick={() => {
                  const nextOpen = !bellOpen
                  setBellOpen(nextOpen)

                  if (nextOpen) {
                    void loadNotifications()
                  }
                }}
                title="通知"
              >
                🔔
                {unreadCount > 0 && (
                  <span className="app-badge">{unreadCount}</span>
                )}
              </button>

              {bellOpen && (
                <div className="app-notify">
                  <div className="app-notify-head">
                    <strong style={{ fontSize: 13 }}>通知</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="app-btn app-btn-sm"
                        onClick={() => void markAllRead()}
                      >
                        全部已读
                      </button>
                      <button
                        type="button"
                        className="app-btn app-btn-sm"
                        onClick={() => void clearReadNotifications()}
                      >
                        清空已读
                      </button>
                    </div>
                  </div>

                  {notifications.length === 0 ? (
                    <p
                      style={{
                        padding: 12,
                        textAlign: 'center',
                        color: '#94a3b8',
                        fontSize: 13,
                      }}
                    >
                      暂无通知
                    </p>
                  ) : (
                    notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={
                          notification.is_read
                            ? 'app-notify-item'
                            : 'app-notify-item app-notify-item-unread'
                        }
                        onClick={() => void markRead(notification.id)}
                      >
                        <p className="app-notify-text">
                          {notification.content}
                        </p>
                        <p className="app-notify-time">
                          {formatBeijingTime(notification.created_at)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}

          <button
            type="button"
            className="app-btn app-btn-sm"
            onClick={() => void handleLogout()}
          >
            登出
          </button>
        </div>
      </header>

      {/* 管理员页面保持原样 */}
      {isAdminView ? (
        <AdminPage />
      ) : (
        <main className="main-content">
          {/* 工作台标题 */}
          <header className="page-header" id="overview">
            <div>
              <div className="page-eyebrow">
                WORKSPACE / OVERVIEW
              </div>
              <h1 className="page-title">工作台</h1>
              <p className="page-subtitle">
                管理任务、规划时间，让每一天更有条理。
              </p>
            </div>

            <div className="header-date">
              <span className="header-date-label">系统时间</span>
              <strong>
                {DateTime.now()
                  .setZone(BEIJING_ZONE)
                  .toFormat('yyyy年MM月dd日')}
              </strong>
              <span>北京时间 UTC+8</span>
            </div>
          </header>

          {/* 全局提示 */}
          {error && (
            <div className="message message-error">
              <span>!</span>
              {error}
            </div>
          )}

          {message && (
            <div className="message message-success">
              <span>✓</span>
              {message}
            </div>
          )}

          {/* 统计卡片 */}
          <section className="stats-grid" id="overview-stats">
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">全部任务</span>
                <span className="stat-icon stat-icon-blue">▤</span>
              </div>
              <div className="stat-value">{totalTasks}</div>
              <div className="stat-description">当前任务总数</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">待完成任务</span>
                <span className="stat-icon stat-icon-orange">◷</span>
              </div>
              <div className="stat-value">{pendingTasks}</div>
              <div className="stat-description">等待处理的任务</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">已完成任务</span>
                <span className="stat-icon stat-icon-green">✓</span>
              </div>
              <div className="stat-value">{completedTasks}</div>
              <div className="stat-description">已经完成的任务</div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">任务完成率</span>
                <span className="stat-icon stat-icon-purple">↗</span>
              </div>
              <div className="stat-value">{completionRate}%</div>
              <div className="stat-description">已完成任务占比</div>
            </div>
          </section>

          {/* 自然语言智能输入 */}
          <section className="card ai-panel section-spacing">
            <div className="ai-panel-heading">
              <div className="ai-panel-symbol">AI</div>
              <div>
                <h2 className="ai-panel-title">智能创建任务</h2>
                <p>
                  用自然语言描述任务，系统会尝试提取任务名称、优先级和截止时间。
                </p>
              </div>
            </div>

            <div className="ai-input-row">
              <input
                type="text"
                value={naturalLanguageText}
                onChange={(e) => setNaturalLanguageText(e.target.value)}
                placeholder="例如：明天下午三点完成课程报告，高优先级"
              />

              <button
                className="btn btn-primary"
                type="button"
                onClick={() => void handleParseTask()}
                disabled={parsing}
              >
                {parsing ? '解析中...' : '智能解析'}
              </button>
            </div>

            {hasParsedTask && (
              <p className="ai-hint">
                已提取任务信息，请在下方表单检查并确认后创建。
              </p>
            )}
          </section>

          {/* 创建任务和空闲时间 */}
          <div className="content-grid section-spacing">
            <section className="card">
              <div className="card-heading">
                <div>
                  <h2 className="card-title">
                    {editingTaskId !== null ? '编辑任务' : '创建新任务'}
                  </h2>
                  <p className="card-description">
                    {editingTaskId !== null
                      ? '修改任务的基本信息'
                      : '填写任务信息，添加到待办列表'}
                  </p>
                </div>

                {editingTaskId !== null && (
                  <span className="badge badge-medium">编辑中</span>
                )}
              </div>

              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="task-title">任务名称</label>
                  <input
                    id="task-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="请输入任务名称"
                    required
                    maxLength={200}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="task-description">任务描述</label>
                  <textarea
                    id="task-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="补充任务相关信息（选填）"
                    rows={3}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="task-priority">优先级</label>
                    <select
                      id="task-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    >
                      <option value="high">高</option>
                      <option value="medium">中</option>
                      <option value="low">低</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="task-due-date">
                      截止时间（北京时间）
                    </label>
                    <input
                      id="task-due-date"
                      type="datetime-local"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-actions">
                  <button
                    className="btn btn-primary"
                    type="submit"
                    disabled={submitting}
                  >
                    {submitting
                      ? '提交中...'
                      : editingTaskId !== null
                        ? '保存修改'
                        : '创建任务'}
                  </button>

                  {editingTaskId !== null && (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={handleCancelEdit}
                    >
                      取消编辑
                    </button>
                  )}
                </div>
              </form>
            </section>

            {/* 空闲时间 */}
            <section className="card" id="time-slots">
              <div className="card-heading">
                <div>
                  <h2 className="card-title">空闲时间管理</h2>
                  <p className="card-description">
                    设置可用于自动排程的时间段
                  </p>
                </div>

                <span className="card-heading-count">
                  {timeSlots.length} 个
                </span>
              </div>

              <form onSubmit={handleAddTimeSlot}>
                <div className="form-group">
                  <label htmlFor="slot-start">开始时间</label>
                  <input
                    id="slot-start"
                    type="datetime-local"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="slot-end">结束时间</label>
                  <input
                    id="slot-end"
                    type="datetime-local"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    required
                  />
                </div>

                <button
                  className="btn btn-primary btn-full"
                  type="submit"
                >
                  + 添加空闲时间
                </button>
              </form>

              <div className="time-slot-list">
                {timeSlots.length === 0 ? (
                  <div className="empty-state compact-empty">
                    暂无空闲时间，请先添加
                  </div>
                ) : (
                  timeSlots.map((slot) => (
                    <div className="time-slot-item" key={slot.id}>
                      <div className="time-slot-indicator" />

                      <div className="time-slot-info">
                        <strong>
                          {formatBeijingTime(slot.start_time)}
                        </strong>
                        <span>
                          至 {formatBeijingTime(slot.end_time)}
                        </span>
                      </div>

                      <button
                        className="icon-button danger-icon"
                        type="button"
                        title="删除空闲时间"
                        onClick={() => void handleDeleteTimeSlot(slot.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* 任务列表 */}
          <section className="card section-spacing" id="tasks">
            <div className="card-heading">
              <div>
                <h2 className="card-title">我的任务</h2>
                <p className="card-description">
                  查看、编辑和管理当前任务
                </p>
              </div>

              <span className="card-heading-count">
                {tasks.length} 项任务
              </span>
            </div>

            {loading ? (
              <div className="empty-state">正在加载任务...</div>
            ) : tasks.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">▤</div>
                <strong>还没有任务</strong>
                <span>创建一个任务，开始规划你的时间吧。</span>
              </div>
            ) : (
              <div className="task-list">
                {tasks.map((task) => (
                  <div className="task-item" key={task.id}>
                    <button
                      className={`task-check ${
                        task.status === 'completed' ? 'checked' : ''
                      }`}
                      type="button"
                      title={
                        task.status === 'completed'
                          ? '恢复为待完成'
                          : '标记为完成'
                      }
                      onClick={() => void handleToggleComplete(task)}
                    >
                      {task.status === 'completed' ? '✓' : ''}
                    </button>

                    <div className="task-main">
                      <div
                        className={`task-title ${
                          task.status === 'completed'
                            ? 'task-completed'
                            : ''
                        }`}
                      >
                        {task.title}
                      </div>

                      {task.description && (
                        <p className="task-description">
                          {task.description}
                        </p>
                      )}

                      <div className="task-meta">
                        <span
                          className={`badge ${
                            task.priority === 'high'
                              ? 'badge-high'
                              : task.priority === 'low'
                                ? 'badge-low'
                                : 'badge-medium'
                          }`}
                        >
                          {task.priority === 'high'
                            ? '高优先级'
                            : task.priority === 'low'
                              ? '低优先级'
                              : '中优先级'}
                        </span>

                        <span
                          className={`badge ${
                            task.status === 'completed'
                              ? 'badge-completed'
                              : 'badge-pending'
                          }`}
                        >
                          {task.status === 'completed'
                            ? '已完成'
                            : '待完成'}
                        </span>

                        {task.due_date && (
                          <span className="task-due-date">
                            截止：{formatBeijingTime(task.due_date)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="task-actions">
                      <button
                        className="btn btn-secondary btn-small"
                        type="button"
                        onClick={() => handleEdit(task)}
                      >
                        编辑
                      </button>

                      <button
                        className="btn btn-secondary btn-small"
                        type="button"
                        onClick={() => {
                          setReminderTaskId(task.id)
                          setReminderTime('')
                        }}
                      >
                        🔔 提醒
                      </button>

                      <button
                        className="btn btn-danger btn-small"
                        type="button"
                        onClick={() => void handleDelete(task.id)}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 日程日历 */}
          <section className="card section-spacing" id="calendar">
            <div className="card-heading calendar-heading">
              <div>
                <h2 className="card-title">日程日历</h2>
                <p className="card-description">
                  查看自动排程生成的任务安排
                </p>
              </div>

              <div className="calendar-actions">
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={() => void handleAutoSchedule()}
                  disabled={autoScheduling || smartScheduling}
                >
                  {autoScheduling ? '正在排程...' : '一键自动排程'}
                </button>

                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void handleSmartSchedule()}
                  disabled={autoScheduling || smartScheduling}
                  title="按优先级、截止时间与用户偏好智能排期，并自动生成提醒"
                >
                  {smartScheduling ? '智能排期中...' : '✦ 智能排期'}
                </button>
              </div>
            </div>

            <div className="calendar-wrapper">
              {loading ? (
                <div className="empty-state">正在加载日程...</div>
              ) : (
                <FullCalendar
                  plugins={[
                    dayGridPlugin,
                    timeGridPlugin,
                    interactionPlugin,
                    luxonPlugin,
                  ]}
                  initialView="dayGridMonth"
                  timeZone={BEIJING_ZONE}
                  locale="zh-cn"
                  headerToolbar={{
                    left: 'prev,next today',
                    center: 'title',
                    right: 'dayGridMonth,timeGridWeek,timeGridDay',
                  }}
                  buttonText={{
                    today: '今天',
                    month: '月',
                    week: '周',
                    day: '日',
                  }}
                  events={calendarEvents}
                  eventClick={handleEventClick}
                  height="auto"
                  dayMaxEvents
                  nowIndicator
                />
              )}
            </div>
          </section>

          <footer className="page-footer">
            智能待办与日程助手 · 所有任务时间统一采用北京时间（UTC+8）
          </footer>
        </main>
      )}

      {/* 设置提醒弹窗 */}
      {reminderTaskId !== null && (
        <div
          className="app-modal-mask"
          onClick={() => setReminderTaskId(null)}
        >
          <div
            className="app-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="app-modal-title">设置提醒</h3>
            <p className="app-modal-sub">
              任务 ID：{reminderTaskId}
            </p>

            <input
              className="app-input"
              type="datetime-local"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
            />

            <div className="app-modal-actions" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="app-btn"
                onClick={() => setReminderTaskId(null)}
              >
                取消
              </button>

              <button
                type="button"
                className="app-btn app-btn-primary"
                onClick={() => void handleCreateReminder(reminderTaskId)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 修改密码弹窗 */}
      {pwdOpen && (
        <div
          className="app-modal-mask"
          onClick={() => setPwdOpen(false)}
        >
          <div
            className="app-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="app-modal-title">修改密码</h3>

            <p className="app-modal-sub">
              账号：{user.username}
              （修改成功后其他设备上的登录会失效）
            </p>

            <div className="app-field">
              <span className="app-label">当前密码</span>
              <input
                className="app-input"
                type="password"
                value={oldPwd}
                onChange={(e) => setOldPwd(e.target.value)}
                placeholder="请输入当前密码"
              />
            </div>

            <div className="app-field">
              <span className="app-label">新密码</span>
              <input
                className="app-input"
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="至少 6 位"
              />
            </div>

            <div className="app-field">
              <span className="app-label">确认新密码</span>
              <input
                className="app-input"
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="再输入一次新密码"
              />
            </div>

            {pwdErr && (
              <div className="app-alert app-alert-error">
                {pwdErr}
              </div>
            )}

            {pwdMsg && (
              <div className="app-alert app-alert-ok">
                {pwdMsg}
              </div>
            )}

            <div className="app-modal-actions" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="app-btn"
                onClick={() => setPwdOpen(false)}
              >
                关闭
              </button>

              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={pwdBusy}
                onClick={() => void handleChangePassword()}
              >
                {pwdBusy ? '提交中...' : '确认修改'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 意见反馈弹窗 */}
      {fbOpen && (
        <div
          className="app-modal-mask"
          onClick={() => setFbOpen(false)}
        >
          <div
            className="app-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="app-modal-title">意见反馈</h3>

            <p className="app-modal-sub">
              使用中遇到问题，或者有想增加的功能，都可以写在这里。
            </p>

            <textarea
              className="app-input"
              style={{
                height: 130,
                padding: 12,
                resize: 'vertical',
                lineHeight: 1.6,
              }}
              value={fbContent}
              maxLength={1000}
              onChange={(e) => setFbContent(e.target.value)}
              placeholder="例如：希望任务列表支持按截止时间排序..."
            />

            <p className="app-modal-sub" style={{ marginTop: 6 }}>
              {fbContent.length}/1000
            </p>

            {fbErr && (
              <div className="app-alert app-alert-error">
                {fbErr}
              </div>
            )}

            {fbMsg && (
              <div className="app-alert app-alert-ok">
                {fbMsg}
              </div>
            )}

            <div className="app-modal-actions" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="app-btn"
                onClick={() => setFbOpen(false)}
              >
                关闭
              </button>

              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={fbBusy}
                onClick={() => void handleSubmitFeedback()}
              >
                {fbBusy ? '提交中...' : '提交反馈'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
