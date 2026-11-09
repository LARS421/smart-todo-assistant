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
import { apiChangePassword, apiLogout, apiMe, apiSubmitFeedback, getToken, request, setToken, type UserInfo } from './api'

// 系统统一使用北京时间
const BEIJING_ZONE = 'Asia/Shanghai'

// 将后端时间解析为北京时间
function parseBeijingTime(value: string): DateTime {
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  const normalizedValue = hasTimezone
    ? value
    : `${value}+08:00`
  return DateTime.fromISO(normalizedValue, {
    setZone: true,
  }).setZone(BEIJING_ZONE)
}

function toBeijingInput(value: string): string {
  const dateTime = parseBeijingTime(value)
  if (!dateTime.isValid) {
    return ''
  }
  return dateTime.toFormat("yyyy-MM-dd'T'HH:mm")
}

function fromBeijingInput(value: string): string | null {
  if (!value) {
    return null
  }
  const dateTime = DateTime.fromFormat(
    value,
    "yyyy-MM-dd'T'HH:mm",
    { zone: BEIJING_ZONE }
  )
  if (!dateTime.isValid) {
    throw new Error('请输入有效的北京时间')
  }
  return dateTime.toISO({ suppressMilliseconds: true })
}

function formatBeijingTime(value: string): string {
  const dateTime = parseBeijingTime(value)
  if (!dateTime.isValid) {
    return '时间格式错误'
  }
  return dateTime.toFormat('yyyy-MM-dd HH:mm')
}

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

interface TimeSlot {
  id: number;
  user_id: number;
  start_time: string;
  end_time: string;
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
  background:
    radial-gradient(900px 420px at 8% -6%, #eef0ff 0%, rgba(238,240,255,0) 60%),
    radial-gradient(800px 400px at 100% 0%, #f6efff 0%, rgba(246,239,255,0) 55%),
    #f7f8fc;
  color: #1c2333;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  text-align: left;
}
.app-topbar {
  position: sticky; top: 0; z-index: 20;
  display: flex; align-items: center; gap: 12px;
  padding: 12px 24px;
  background: rgba(255,255,255,0.9);
  border-bottom: 1px solid #e9ecf4;
  backdrop-filter: blur(10px);
}
.app-brand { display: flex; align-items: center; gap: 10px; }
.app-logo {
  width: 34px; height: 34px; border-radius: 10px;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: #fff; font-size: 15px; font-weight: 600;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 8px 18px -10px rgba(99,102,241,0.9);
  letter-spacing: 0;
}
.app-title { font-size: 17px; font-weight: 600; color: #1c2333; margin: 0; letter-spacing: 0; }
.app-topbar-right { margin-left: auto; display: flex; align-items: center; gap: 10px; position: relative; }
.app-user {
  display: flex; align-items: center; gap: 8px;
  padding: 4px 12px 4px 4px; background: #f3f4fa; border-radius: 999px;
  font-size: 13px; color: #4b5565;
}
.app-avatar {
  width: 26px; height: 26px; border-radius: 50%;
  background: linear-gradient(135deg, #c7d2fe, #ddd6fe);
  color: #4338ca; font-size: 13px; font-weight: 600;
  display: flex; align-items: center; justify-content: center;
}
.app-icon-btn {
  position: relative; width: 36px; height: 36px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 10px; border: 1px solid #e6e9f2; background: #fff;
  font-size: 16px; cursor: pointer; transition: background 0.18s, border-color 0.18s;
}
.app-icon-btn:hover { background: #f5f6fb; border-color: #d8dded; }
.app-badge {
  position: absolute; top: -5px; right: -5px;
  min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
  background: #ef4444; color: #fff; font-size: 11px;
  display: flex; align-items: center; justify-content: center;
}
.app-main { max-width: 1180px; margin: 0 auto; padding: 22px 24px 64px; box-sizing: border-box; }
.app-grid { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(290px, 1fr); gap: 20px; align-items: start; }
.app-col { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.app-card {
  background: #fff; border: 1px solid #eceef5; border-radius: 16px;
  padding: 20px; box-sizing: border-box;
  box-shadow: 0 14px 34px -26px rgba(28,35,51,0.3);
}
.app-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 16px; }
.app-card-title { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; color: #1c2333; margin: 0; letter-spacing: 0; }
.app-count { font-size: 12px; font-weight: 500; color: #6366f1; background: #eef0ff; border-radius: 999px; padding: 2px 9px; }
.app-field { display: block; margin-bottom: 14px; }
.app-label { display: block; font-size: 13px; font-weight: 500; color: #5b657a; margin-bottom: 6px; }
.app-input, .app-select, .app-textarea {
  width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px;
  font-size: 14px; font-family: inherit; color: #1c2333;
  background: #fff; border: 1px solid #e2e6f0; border-radius: 10px; outline: none;
  transition: border-color 0.18s, box-shadow 0.18s;
}
.app-textarea { height: auto; padding: 10px 12px; resize: vertical; line-height: 1.55; }
.app-input:focus, .app-select:focus, .app-textarea:focus {
  border-color: #8b8ff5; box-shadow: 0 0 0 3px rgba(99,102,241,0.14);
}
.app-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 14px; font-size: 13px; font-weight: 500; font-family: inherit;
  border-radius: 9px; border: 1px solid #e6e9f2; background: #fff; color: #4b5565;
  cursor: pointer; white-space: nowrap;
  transition: background 0.18s, border-color 0.18s, filter 0.18s;
}
.app-btn:hover { background: #f5f6fb; border-color: #d8dded; }
.app-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.app-btn-primary {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  border-color: transparent; color: #fff;
  box-shadow: 0 12px 22px -16px rgba(99,102,241,0.95);
}
.app-btn-primary:hover { background: linear-gradient(135deg, #6366f1, #8b5cf6); filter: brightness(1.06); }
.app-btn-danger { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
.app-btn-danger:hover { background: #fee2e2; border-color: #fca5a5; }
.app-btn-warn { background: #fffbeb; border-color: #fde68a; color: #b45309; }
.app-btn-warn:hover { background: #fef3c7; border-color: #fcd34d; }
.app-btn-sm { height: 30px; padding: 0 10px; font-size: 12px; border-radius: 8px; }
.app-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.app-empty { padding: 26px 0; text-align: center; color: #98a1b3; font-size: 13px; }
.app-task { padding: 14px 0; border-top: 1px dashed #eef0f6; }
.app-task-first { border-top: 0; padding-top: 0; }
.app-task-title { font-size: 14px; font-weight: 600; color: #1c2333; margin: 0; line-height: 1.5; letter-spacing: 0; }
.app-task-title-done { text-decoration: line-through; color: #98a1b3; }
.app-task-desc { font-size: 12.5px; color: #7b8497; margin: 6px 0 0; line-height: 1.6; }
.app-meta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 9px; }
.app-chip { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; background: #f4f5fa; color: #5b657a; }
.app-chip-p1 { background: #fef2f2; color: #dc2626; }
.app-chip-p2 { background: #fffbeb; color: #b45309; }
.app-chip-ok { background: #ecfdf5; color: #047857; }
.app-chip-wait { background: #eff6ff; color: #1d4ed8; }
.app-slot-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-top: 1px dashed #eef0f6; font-size: 12.5px; color: #4b5565; }
.app-notify {
  position: absolute; top: 46px; right: 0; width: 320px; max-height: 380px; overflow: auto;
  background: #fff; border: 1px solid #e6e9f2; border-radius: 14px; padding: 6px; z-index: 30;
  box-shadow: 0 26px 50px -30px rgba(28,35,51,0.4);
}
.app-notify-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px 10px; }
.app-notify-item { padding: 10px; border-radius: 10px; cursor: pointer; }
.app-notify-item:hover { background: #f6f7fb; }
.app-notify-item-unread { background: #f8f9ff; }
.app-notify-text { font-size: 13px; color: #1c2333; margin: 0; line-height: 1.5; }
.app-notify-time { font-size: 11.5px; color: #98a1b3; margin: 5px 0 0; }
.app-modal-mask {
  position: fixed; inset: 0; z-index: 60; padding: 20px;
  background: rgba(20,24,38,0.36); backdrop-filter: blur(2px);
  display: flex; align-items: center; justify-content: center;
}
.app-modal {
  width: 100%; max-width: 360px; background: #fff; border-radius: 16px; padding: 22px;
  box-shadow: 0 30px 60px -30px rgba(20,24,38,0.55);
}
.app-modal-title { font-size: 15px; font-weight: 600; color: #1c2333; margin: 0 0 6px; }
.app-modal-sub { font-size: 12.5px; color: #8a93a8; margin: 0 0 14px; }
.app-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
.app-alert { font-size: 12.5px; line-height: 1.5; padding: 9px 12px; border-radius: 9px; margin-top: 12px; text-align: left; }
.app-alert-error { background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; }
.app-alert-ok { background: #ecfdf5; border: 1px solid #bbf7d0; color: #047857; }
@media (max-width: 980px) {
  .app-grid { grid-template-columns: 1fr; }
  .app-main { padding: 16px 14px 48px; }
  .app-topbar { padding: 10px 14px; }
  .app-title { font-size: 15px; }
  .app-user { display: none; }
}
`

function App() {
  // 登录态
  const [user, setUser] = useState<UserInfo | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  // 当前视图：主页面 / 管理员界面
  const [view, setView] = useState<'main' | 'admin'>('main')

  // 修改密码弹窗
  const [pwdOpen, setPwdOpen] = useState(false)
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdMsg, setPwdMsg] = useState('')
  const [pwdErr, setPwdErr] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)

  // 意见反馈弹窗
  const [fbOpen, setFbOpen] = useState(false)
  const [fbContent, setFbContent] = useState('')
  const [fbMsg, setFbMsg] = useState('')
  const [fbErr, setFbErr] = useState('')
  const [fbBusy, setFbBusy] = useState(false)

  const [tasks, setTasks] = useState<Task[]>([])
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [autoScheduling, setAutoScheduling] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [bellOpen, setBellOpen] = useState(false)
  const [reminderTaskId, setReminderTaskId] = useState<number | null>(null)
  const [reminderTime, setReminderTime] = useState('')

  // 任务表单
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)

  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([])
  const [slotStart, setSlotStart] = useState('')
  const [slotEnd, setSlotEnd] = useState('')

  // 启动时恢复登录态
  useEffect(() => {
    async function restore() {
      const token = getToken()
      if (!token) {
        setAuthLoading(false)
        return
      }
      try {
        const u = await apiMe()
        setUser(u)
        // 管理员只进管理后台，不进待办主页
        if (u.is_admin) {
          setView('admin')
        }
      } catch {
        setToken(null)
      } finally {
        setAuthLoading(false)
      }
    }
    const timer = setTimeout(() => {
      void restore()
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  // 登录过期事件 → 回到登录页
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  // 拉未读数
  async function loadUnreadCount() {
    try {
      const data = await request<{ count: number }>('/api/notifications/unread-count')
      setUnreadCount(data.count)
    } catch {
      // 静默失败，不阻塞主流程
    }
  }

  // 拉通知列表
  async function loadNotifications() {
    try {
      const data = await request<Notification[]>('/api/notifications/')
      setNotifications(data)
    } catch {
      // 静默失败
    }
  }

  // 给某个任务创建提醒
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

  // 标记单条已读
  async function markRead(id: number) {
    try {
      await request(`/api/notifications/${id}/read`, { method: 'POST' })
      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默
    }
  }

  // 全部已读
  async function markAllRead() {
    try {
      await request('/api/notifications/read-all', { method: 'POST' })
      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默
    }
  }

  // 获取任务列表
  async function loadTasks() {
    try {
      const data = await request<Task[]>('/api/tasks/')
      setTasks(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取任务失败')
    }
  }

  // 获取日程列表
  async function loadSchedules() {
    try {
      const data = await request<Schedule[]>('/api/schedules/')
      setSchedules(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取日程失败')
    }
  }

  // 一键自动排程
  async function handleAutoSchedule() {
    setAutoScheduling(true)
    setError('')
    setMessage('')
    try {
      const data = await request<{ message: string }>('/api/schedules/auto-generate', {
        method: 'POST',
        body: JSON.stringify({
          duration_minutes: 60,
        }),
      })
      await loadSchedules()
      setMessage(data.message || '自动排程完成！')
    } catch (err) {
      setError(err instanceof Error ? err.message : '自动排程失败')
    } finally {
      setAutoScheduling(false)
    }
  }

  // 新增空闲时间
  async function handleAddTimeSlot(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!slotStart || !slotEnd) {
      setError('请选择空闲时间的开始和结束时间')
      return
    }
    const start = DateTime.fromFormat(slotStart, "yyyy-MM-dd'T'HH:mm", { zone: BEIJING_ZONE })
    const end = DateTime.fromFormat(slotEnd, "yyyy-MM-dd'T'HH:mm", { zone: BEIJING_ZONE })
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

  // 获取空闲时间列表
  async function loadTimeSlots() {
    try {
      const data = await request<TimeSlot[]>('/api/time-slots/')
      setTimeSlots(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取空闲时间失败')
    }
  }

  // 删除空闲时间
  async function handleDeleteTimeSlot(id: number) {
    try {
      await request(`/api/time-slots/${id}`, { method: 'DELETE' })
      setMessage('空闲时间删除成功！')
      setError('')
      await loadTimeSlots()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除空闲时间失败')
    }
  }

  // 页面首次加载时获取任务、日程和空闲时间
  useEffect(() => {
    if (!user) {
      return
    }

    let ignore = false

    async function fetchInitialData() {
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

    const initialTimer = setTimeout(() => {
      void loadUnreadCount()  // 进页面立即拉一次未读数
    }, 0)

    const timer = setInterval(() => {
      void loadUnreadCount()
    }, 15000)

    return () => {
      ignore = true
      clearTimeout(initialTimer)
      clearInterval(timer)
    }
  }, [user])

  // 将后端日程转换成 FullCalendar 事件
  const calendarEvents = schedules.map((schedule) => {
    const task = tasks.find((item) => item.id === schedule.task_id)
    return {
      id: String(schedule.id),
      title: task ? task.title : `任务 ${schedule.task_id}`,
      start: schedule.start_time,
      end: schedule.end_time,
      backgroundColor: '#6366f1',
      borderColor: '#6366f1',
      extendedProps: {
        taskId: schedule.task_id,
        status: schedule.status,
        description: task?.description || '暂无任务描述',
        priority: task?.priority || '未知',
      },
    }
  })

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
      `描述：${props.description}`
    )
  }

  function handleEdit(task: Task) {
    setEditingTaskId(task.id)
    setTitle(task.title)
    setDescription(task.description || '')
    setPriority(task.priority)
    if (task.due_date) {
      setDueDate(toBeijingInput(task.due_date))
    } else {
      setDueDate('')
    }
    setError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleCancelEdit() {
    setEditingTaskId(null)
    setTitle('')
    setDescription('')
    setPriority('medium')
    setDueDate('')
    setError('')
    setMessage('')
  }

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
        ...(editingTaskId === null
          ? { category_id: null }
          : {}),
      }
      await request(
        editingTaskId !== null
          ? `/api/tasks/${editingTaskId}`
          : '/api/tasks/',
        {
          method: editingTaskId !== null ? 'PUT' : 'POST',
          body: JSON.stringify(taskData),
        }
      )
      const wasEditing = editingTaskId !== null
      setTitle('')
      setDescription('')
      setPriority('medium')
      setDueDate('')
      setEditingTaskId(null)
      setMessage(wasEditing ? '任务修改成功！' : '任务创建成功！')
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleComplete(task: Task) {
    const newStatus = task.status === 'completed' ? 'pending' : 'completed'
    try {
      await request(
        `/api/tasks/${task.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ status: newStatus }),
        }
      )
      setMessage(
        newStatus === 'completed' ? '任务已完成！' : '任务已恢复为待完成！'
      )
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改任务状态失败')
    }
  }

  async function handleDelete(taskId: number) {
    const confirmed = window.confirm('确定要删除这个任务吗？')
    if (!confirmed) {
      return
    }
    try {
      await request(
        `/api/tasks/${taskId}`,
        { method: 'DELETE' }
      )
      setMessage('任务删除成功！')
      await loadTasks()
      await loadSchedules()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除任务失败')
    }
  }

  async function handleLogout() {
    try {
      await apiLogout()
    } catch {
      // 忽略登出接口异常，本地一律清除
    }
    setToken(null)
    setUser(null)
    setView('main')
  }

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

  // 登录页加载中
  if (authLoading) {
    return (
      <div className="app-shell">
        <style>{APP_CSS}</style>
        <div className="app-main">
          <p className="app-empty">正在加载…</p>
        </div>
      </div>
    )
  }

  // 未登录 → 显示登录/注册页
  if (!user) {
    return (
      <AuthPage
        onAuth={() => {
          void (async () => {
            try {
              const me = await apiMe()
              setUser(me)
              // 管理员登录后直接进入管理后台
              if (me.is_admin) {
                setView('admin')
              }
            } catch {
              // 静默
            }
          })()
        }}
      />
    )
  }

  const priorityLabel = (value: string) =>
    value === 'high' ? '高优先级' : value === 'low' ? '低优先级' : '中优先级'
  const priorityClass = (value: string) =>
    value === 'high' ? 'app-chip app-chip-p1' : value === 'low' ? 'app-chip' : 'app-chip app-chip-p2'

  return (
    <div className="app-shell">
      <style>{APP_CSS}</style>

      {/* 顶栏 */}
      <header className="app-topbar">
        <div className="app-brand">
          <div className="app-logo">记</div>
          <h1 className="app-title">智能待办与日程助手</h1>
        </div>

        <div className="app-topbar-right">
          <div className="app-user">
            <span className="app-avatar">{user.username.slice(0, 1).toUpperCase()}</span>
            <span>{user.username}</span>
          </div>

          <button
            type="button"
            className="app-btn app-btn-sm"
            onClick={() => { setPwdOpen(true); setPwdMsg(''); setPwdErr('') }}
          >
            修改密码
          </button>

          {!user.is_admin && (
            <button
              type="button"
              className="app-btn app-btn-sm"
              onClick={() => { setFbOpen(true); setFbMsg(''); setFbErr('') }}
            >
              意见反馈
            </button>
          )}

          {!user.is_admin && (
            <button
              type="button"
              className="app-icon-btn"
              onClick={() => { setBellOpen(!bellOpen); if (!bellOpen) void loadNotifications() }}
              title="通知"
            >
              🔔
              {unreadCount > 0 && <span className="app-badge">{unreadCount}</span>}
            </button>
          )}

          <button type="button" className="app-btn app-btn-sm" onClick={handleLogout}>
            登出
          </button>

          {!user.is_admin && bellOpen && (
            <div className="app-notify">
              <div className="app-notify-head">
                <strong style={{ fontSize: 13 }}>通知</strong>
                <button type="button" className="app-btn app-btn-sm" onClick={markAllRead}>
                  全部已读
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="app-empty">暂无通知</p>
              ) : (
                notifications.map(n => (
                  <div
                    key={n.id}
                    className={n.is_read ? 'app-notify-item' : 'app-notify-item app-notify-item-unread'}
                    onClick={() => void markRead(n.id)}
                  >
                    <p className="app-notify-text">{n.content}</p>
                    <p className="app-notify-time">{formatBeijingTime(n.created_at)}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </header>

      {user.is_admin || view === 'admin' ? (
        <AdminPage />
      ) : (
        <main className="app-main">
        <div className="app-grid">
          {/* 左栏：日历 + 任务列表 */}
          <div className="app-col">
            <section className="app-card">
              <div className="app-card-head">
                <h2 className="app-card-title">
                  日程日历
                  <span className="app-count">{schedules.length} 条日程</span>
                </h2>
                <button
                  type="button"
                  className="app-btn app-btn-primary app-btn-sm"
                  onClick={handleAutoSchedule}
                  disabled={autoScheduling}
                >
                  {autoScheduling ? '排程中…' : '一键自动排程'}
                </button>
              </div>

              {loading ? (
                <p className="app-empty">正在加载日程…</p>
              ) : (
                <FullCalendar
                  plugins={[
                    dayGridPlugin,
                    timeGridPlugin,
                    interactionPlugin,
                    luxonPlugin,
                  ]}
                  timeZone="Asia/Shanghai"
                  initialView="dayGridMonth"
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
                  locale="zh-cn"
                  height="auto"
                  events={calendarEvents}
                  eventClick={handleEventClick}
                  displayEventTime={true}
                  allDaySlot={false}
                  slotMinTime="06:00:00"
                  slotMaxTime="22:00:00"
                />
              )}
            </section>

            <section className="app-card">
              <div className="app-card-head">
                <h2 className="app-card-title">
                  任务列表
                  <span className="app-count">{tasks.length} 个任务</span>
                </h2>
              </div>

              {loading && <p className="app-empty">正在加载任务…</p>}
              {!loading && tasks.length === 0 && <p className="app-empty">目前还没有任务，先在右侧新建一个吧</p>}

              {tasks.map((task, index) => (
                <div key={task.id} className={index === 0 ? 'app-task app-task-first' : 'app-task'}>
                  <div>
                    <h3 className={task.status === 'completed' ? 'app-task-title app-task-title-done' : 'app-task-title'}>
                      {task.title}
                    </h3>
                    <p className="app-task-desc">{task.description || '暂无描述'}</p>
                  </div>

                  <div className="app-meta">
                    <span className={priorityClass(task.priority)}>{priorityLabel(task.priority)}</span>
                    <span className={task.status === 'completed' ? 'app-chip app-chip-ok' : 'app-chip app-chip-wait'}>
                      {task.status === 'completed' ? '已完成' : '待完成'}
                    </span>
                    <span className="app-chip">
                      截止 {task.due_date ? formatBeijingTime(task.due_date) : '未设置'}
                    </span>
                  </div>

                  <div className="app-actions">
                    <button type="button" className="app-btn app-btn-sm" onClick={() => handleEdit(task)}>
                      编辑
                    </button>
                    <button type="button" className="app-btn app-btn-sm" onClick={() => handleToggleComplete(task)}>
                      {task.status === 'completed' ? '恢复任务' : '标记完成'}
                    </button>
                    <button
                      type="button"
                      className="app-btn app-btn-sm app-btn-warn"
                      onClick={() => { setReminderTaskId(task.id); setReminderTime('') }}
                    >
                      🔔 提醒
                    </button>
                    <button
                      type="button"
                      className="app-btn app-btn-sm app-btn-danger"
                      onClick={() => handleDelete(task.id)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}

              {error && <div className="app-alert app-alert-error">{error}</div>}
              {message && <div className="app-alert app-alert-ok">{message}</div>}
            </section>
          </div>

          {/* 右栏：新建任务 + 空闲时间 */}
          <div className="app-col">
            <section className="app-card">
              <div className="app-card-head">
                <h2 className="app-card-title">
                  {editingTaskId !== null ? '编辑任务' : '新建任务'}
                </h2>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="app-field">
                  <span className="app-label">任务标题</span>
                  <input
                    className="app-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="请输入任务标题"
                    required
                    maxLength={200}
                  />
                </div>

                <div className="app-field">
                  <span className="app-label">任务描述</span>
                  <textarea
                    className="app-textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="请输入任务描述（选填）"
                    rows={3}
                  />
                </div>

                <div className="app-field">
                  <span className="app-label">优先级</span>
                  <select
                    className="app-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="low">低</option>
                    <option value="medium">中</option>
                    <option value="high">高</option>
                  </select>
                </div>

                <div className="app-field">
                  <span className="app-label">截止时间（选填）</span>
                  <input
                    className="app-input"
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="app-btn app-btn-primary" disabled={submitting} style={{ flex: 1 }}>
                    {submitting
                      ? '正在提交…'
                      : editingTaskId !== null
                        ? '保存修改'
                        : '添加任务'}
                  </button>
                  {editingTaskId !== null && (
                    <button type="button" className="app-btn" onClick={handleCancelEdit}>
                      取消
                    </button>
                  )}
                </div>
              </form>
            </section>

            <section className="app-card">
              <div className="app-card-head">
                <h2 className="app-card-title">
                  空闲时间
                  <span className="app-count">{timeSlots.length} 段</span>
                </h2>
              </div>

              <form onSubmit={handleAddTimeSlot}>
                <div className="app-field">
                  <span className="app-label">开始时间</span>
                  <input
                    className="app-input"
                    type="datetime-local"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    required
                  />
                </div>

                <div className="app-field">
                  <span className="app-label">结束时间</span>
                  <input
                    className="app-input"
                    type="datetime-local"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="app-btn app-btn-primary" style={{ width: '100%' }}>
                  添加空闲时间
                </button>
              </form>

              {timeSlots.length === 0 ? (
                <p className="app-empty">暂时没有设置空闲时间</p>
              ) : (
                timeSlots.map((slot) => (
                  <div key={slot.id} className="app-slot-row">
                    <div>
                      <div>{formatBeijingTime(slot.start_time)}</div>
                      <div style={{ color: '#98a1b3' }}>至 {formatBeijingTime(slot.end_time)}</div>
                    </div>
                    <button
                      type="button"
                      className="app-btn app-btn-sm app-btn-danger"
                      onClick={() => void handleDeleteTimeSlot(slot.id)}
                    >
                      删除
                    </button>
                  </div>
                ))
              )}
            </section>
          </div>
        </div>
        </main>
      )}

      {/* 设置提醒弹窗 */}
      {reminderTaskId !== null && (
        <div className="app-modal-mask" onClick={() => setReminderTaskId(null)}>
          <div className="app-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="app-modal-title">设置提醒</h3>
            <p className="app-modal-sub">任务 ID：{reminderTaskId}</p>
            <input
              className="app-input"
              type="datetime-local"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
            />
            <div className="app-modal-actions" style={{ marginTop: 16 }}>
              <button type="button" className="app-btn" onClick={() => setReminderTaskId(null)}>
                取消
              </button>
              <button
                type="button"
                className="app-btn app-btn-primary"
                onClick={() => handleCreateReminder(reminderTaskId)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 修改密码弹窗 */}
      {pwdOpen && (
        <div className="app-modal-mask" onClick={() => setPwdOpen(false)}>
          <div className="app-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="app-modal-title">修改密码</h3>
            <p className="app-modal-sub">
              账号：{user.username}（修改成功后其他设备上的登录会失效）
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

            {pwdErr && <div className="app-alert app-alert-error">{pwdErr}</div>}
            {pwdMsg && <div className="app-alert app-alert-ok">{pwdMsg}</div>}

            <div className="app-modal-actions" style={{ marginTop: 16 }}>
              <button type="button" className="app-btn" onClick={() => setPwdOpen(false)}>
                关闭
              </button>
              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={pwdBusy}
                onClick={handleChangePassword}
              >
                确认修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 意见反馈弹窗 */}
      {fbOpen && (
        <div className="app-modal-mask" onClick={() => setFbOpen(false)}>
          <div className="app-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="app-modal-title">意见反馈</h3>
            <p className="app-modal-sub">
              使用中遇到问题、或者有想加的功能，都可以写在这里，管理员能在后台看到。
            </p>
            <textarea
              className="app-input"
              style={{ height: 130, padding: 12, resize: 'vertical', lineHeight: 1.6 }}
              value={fbContent}
              maxLength={1000}
              onChange={(e) => setFbContent(e.target.value)}
              placeholder="例如：希望任务列表支持按截止时间排序；某处按钮点了没反应……"
            />
            <p className="app-modal-sub" style={{ marginTop: 6 }}>
              {fbContent.length}/1000
            </p>

            {fbErr && <div className="app-alert app-alert-error">{fbErr}</div>}
            {fbMsg && <div className="app-alert app-alert-ok">{fbMsg}</div>}

            <div className="app-modal-actions" style={{ marginTop: 12 }}>
              <button type="button" className="app-btn" onClick={() => setFbOpen(false)}>
                关闭
              </button>
              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={fbBusy}
                onClick={handleSubmitFeedback}
              >
                提交反馈
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
