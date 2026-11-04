import { useEffect, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import luxonPlugin from '@fullcalendar/luxon3'
import type { EventClickArg } from '@fullcalendar/core'
import { DateTime } from 'luxon'
import './App.css'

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

interface Reminder {
  id: number
  task_id: number
  remind_at: string
  reminder_type: string
  status: string
  overdue_reminded: boolean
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

function App() {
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

  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');

  // 拉未读数
  async function loadUnreadCount() {
    try {
      const r = await fetch('/api/notifications/unread-count?user_id=1')
      if (r.ok) {
        const data = await r.json()
        setUnreadCount(data.count)
      }
    } catch {
      // 静默失败，不阻塞主流程
    }
  }

  // 拉通知列表
  async function loadNotifications() {
    try {
      const r = await fetch('/api/notifications/?user_id=1')
      if (r.ok) {
        const data: Notification[] = await r.json()
        setNotifications(data)
      }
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
      const r = await fetch('/api/reminders/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          remind_at: fromBeijingInput(reminderTime),
          reminder_type: 'system',
        }),
      })
      if (r.ok) {
        setMessage('提醒设置成功！')
        setReminderTaskId(null)
        setReminderTime('')
        setError('')
      } else {
        const data = await r.json()
        setError(data.detail || '设置提醒失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '设置提醒失败')
    }
  }

  // 标记单条已读
  async function markRead(id: number) {
    try {
      await fetch(`/api/notifications/${id}/read`, { method: 'POST' })
      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默
    }
  }

  // 全部已读
  async function markAllRead() {
    try {
      await fetch('/api/notifications/read-all?user_id=1', { method: 'POST' })
      await loadNotifications()
      await loadUnreadCount()
    } catch {
      // 静默
    }
  }

  // 获取任务列表
  async function loadTasks() {
    try {
      const response = await fetch('/api/tasks/?user_id=1')
      if (!response.ok) {
        throw new Error('获取任务列表失败')
      }
      const data: Task[] = await response.json()
      setTasks(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取任务失败')
    }
  }

  // 获取日程列表
  async function loadSchedules() {
    try {
      const response = await fetch('/api/schedules/?user_id=1')
      if (!response.ok) {
        throw new Error('获取日程列表失败')
      }
      const data: Schedule[] = await response.json()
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
      const response = await fetch('/api/schedules/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 1,
          duration_minutes: 60,
        }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(
          typeof data.detail === 'string' ? data.detail : '自动排程失败'
        )
      }
      const data = await response.json()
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
    e.preventDefault();
    if (!slotStart || !slotEnd) {
      setError('请选择空闲时间的开始和结束时间');
      return;
    }
    const start = DateTime.fromFormat(slotStart, "yyyy-MM-dd'T'HH:mm", { zone: BEIJING_ZONE })
    const end = DateTime.fromFormat(slotEnd, "yyyy-MM-dd'T'HH:mm", { zone: BEIJING_ZONE })
    if (!start.isValid || !end.isValid || start >= end) {
      setError('结束时间必须晚于开始时间');
      return;
    }
    try {
      const response = await fetch('/api/time-slots/?user_id=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_time: fromBeijingInput(slotStart),
          end_time: fromBeijingInput(slotEnd),
        }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || '添加空闲时间失败');
      }
      setSlotStart('');
      setSlotEnd('');
      setMessage('空闲时间添加成功！');
      setError('');
      await loadTimeSlots();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加空闲时间失败');
    }
  }

  // 获取空闲时间列表
  async function loadTimeSlots() {
    try {
      const response = await fetch('/api/time-slots/?user_id=1');
      if (!response.ok) {
        throw new Error('获取空闲时间失败');
      }
      const data: TimeSlot[] = await response.json();
      setTimeSlots(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取空闲时间失败');
    }
  }

  // 删除空闲时间
  async function handleDeleteTimeSlot(id: number) {
    try {
      const response = await fetch(`/api/time-slots/${id}?user_id=1`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('删除空闲时间失败');
      }
      setMessage('空闲时间删除成功！');
      setError('');
      await loadTimeSlots();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除空闲时间失败');
    }
  }

  // 页面首次加载时获取任务、日程和空闲时间
  useEffect(() => {
    let ignore = false

    async function fetchInitialData() {
      try {
        const [taskResponse, scheduleResponse, timeSlotResponse] = await Promise.all([
          fetch('/api/tasks/?user_id=1'),
          fetch('/api/schedules/?user_id=1'),
          fetch('/api/time-slots/?user_id=1'),
        ])
        if (!taskResponse.ok || !scheduleResponse.ok || !timeSlotResponse.ok) {
          throw new Error('获取任务、日程或空闲时间失败')
        }
        const taskData: Task[] = await taskResponse.json()
        const scheduleData: Schedule[] = await scheduleResponse.json()
        const timeSlotData: TimeSlot[] = await timeSlotResponse.json()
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
    void loadUnreadCount()  // 进页面立即拉一次未读数

    const timer = setInterval(() => {
      void loadUnreadCount()
    }, 15000)

    return () => {
      ignore = true
      clearInterval(timer)
    }
  }, [])

  // 将后端日程转换成 FullCalendar 事件
  const calendarEvents = schedules.map((schedule) => {
    const task = tasks.find((item) => item.id === schedule.task_id)
    return {
      id: String(schedule.id),
      title: task ? task.title : `任务 ${schedule.task_id}`,
      start: schedule.start_time,
      end: schedule.end_time,
      backgroundColor: '#3788d8',
      borderColor: '#3788d8',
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
          ? { category_id: null, user_id: 1 }
          : {}),
      }
      const response = await fetch(
        editingTaskId !== null
          ? `/api/tasks/${editingTaskId}?user_id=1`
          : '/api/tasks/',
        {
          method: editingTaskId !== null ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(taskData),
        }
      )
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || '提交任务失败')
      }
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
      const response = await fetch(
        `/api/tasks/${task.id}?user_id=1`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        }
      )
      if (!response.ok) {
        throw new Error('修改任务状态失败')
      }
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
      const response = await fetch(
        `/api/tasks/${taskId}?user_id=1`,
        { method: 'DELETE' }
      )
      if (!response.ok) {
        throw new Error('删除任务失败')
      }
      setMessage('任务删除成功！')
      await loadTasks()
      await loadSchedules()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除任务失败')
    }
  }

  return (
    <main
      style={{
        maxWidth: '1100px',
        margin: '40px auto',
        padding: '24px',
        textAlign: 'left',
      }}
    >
      {/* 标题 + 通知铃铛 */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', position: 'relative' }}>
        <h1 style={{ margin: 0 }}>智能待办与日程助手</h1>
        <button
          onClick={() => { setBellOpen(!bellOpen); if (!bellOpen) loadNotifications() }}
          style={{ position: 'relative', fontSize: '20px', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          🔔
          {unreadCount > 0 && (
            <span style={{
              position: 'absolute', top: '-4px', right: '-8px',
              background: 'red', color: 'white', borderRadius: '50%',
              padding: '2px 6px', fontSize: '12px',
            }}>
              {unreadCount}
            </span>
          )}
        </button>

        {bellOpen && (
          <div style={{
            position: 'absolute', top: '40px', right: '0', width: '320px',
            background: 'white', border: '1px solid #888', borderRadius: '8px',
            padding: '12px', zIndex: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <strong>通知</strong>
              <button onClick={markAllRead} style={{ fontSize: '12px' }}>全部已读</button>
            </div>
            {notifications.length === 0 ? (
              <p>暂无通知</p>
            ) : (
              notifications.map(n => (
                <div
                  key={n.id}
                  onClick={() => markRead(n.id)}
                  style={{
                    padding: '8px', borderBottom: '1px solid #eee', cursor: 'pointer',
                    background: n.is_read ? '#f5f5f5' : 'white',
                  }}
                >
                  <p style={{ margin: 0 }}>{n.content}</p>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#888' }}>
                    {formatBeijingTime(n.created_at)}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      

      {/* 空闲时间管理 */}
      <section
        style={{
          marginTop: '30px',
          padding: '24px',
          border: '1px solid #888',
          borderRadius: '12px',
        }}
      >
        <h2>空闲时间管理</h2>
        <form onSubmit={handleAddTimeSlot}>
          <div style={{ marginBottom: '16px' }}>
            <label>开始时间</label>
            <input
              type="datetime-local"
              value={slotStart}
              onChange={(e) => setSlotStart(e.target.value)}
              required
              style={{ display: 'block', padding: '10px', marginTop: '6px' }}
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label>结束时间</label>
            <input
              type="datetime-local"
              value={slotEnd}
              onChange={(e) => setSlotEnd(e.target.value)}
              required
              style={{ display: 'block', padding: '10px', marginTop: '6px' }}
            />
          </div>
          <button type="submit">添加空闲时间</button>
        </form>

        <h3>已设置的空闲时间（{timeSlots.length}）</h3>
        {timeSlots.length === 0 ? (
          <p>暂时没有设置空闲时间。</p>
        ) : (
          timeSlots.map((slot) => (
            <div
              key={slot.id}
              style={{
                marginTop: '12px',
                padding: '12px',
                border: '1px solid #ccc',
                borderRadius: '8px',
              }}
            >
              <p>开始：{formatBeijingTime(slot.start_time)}</p>
              <p>结束：{formatBeijingTime(slot.end_time)}</p>
              <button type="button" onClick={() => handleDeleteTimeSlot(slot.id)}>
                删除
              </button>
            </div>
          ))
        )}
      </section>

      {/* 日程日历 */}
      <section
        style={{
          marginTop: '30px',
          padding: '24px',
          border: '1px solid #888',
          borderRadius: '12px',
        }}
      >
        <h2>日程日历</h2>
        <div style={{ marginBottom: '16px' }}>
          <button
            type="button"
            onClick={handleAutoSchedule}
            disabled={autoScheduling}
          >
            {autoScheduling ? '正在自动排程...' : '一键自动排程'}
          </button>
        </div>
        {loading ? (
          <p>正在加载日程...</p>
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

      {/* 新增任务或编辑任务表单 */}
      <section
        style={{
          marginTop: '30px',
          padding: '24px',
          border: '1px solid #888',
          borderRadius: '12px',
        }}
      >
        <h2>{editingTaskId !== null ? '编辑任务' : '新增任务'}</h2>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label>任务标题</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="请输入任务标题"
              required
              maxLength={200}
              style={{
                display: 'block',
                width: '100%',
                padding: '10px',
                marginTop: '6px',
              }}
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label>任务描述</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="请输入任务描述（选填）"
              rows={3}
              style={{
                display: 'block',
                width: '100%',
                padding: '10px',
                marginTop: '6px',
              }}
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label>优先级</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              style={{
                display: 'block',
                padding: '10px',
                marginTop: '6px',
              }}
            >
              <option value="low">低</option>
              <option value="medium">中</option>
              <option value="high">高</option>
            </select>
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label>截止时间（选填）</label>
            <input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              style={{
                display: 'block',
                padding: '10px',
                marginTop: '6px',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button type="submit" disabled={submitting}>
              {submitting
                ? '正在提交...'
                : editingTaskId !== null
                  ? '保存修改'
                  : '添加任务'}
            </button>
            {editingTaskId !== null && (
              <button type="button" onClick={handleCancelEdit}>
                取消编辑
              </button>
            )}
          </div>
        </form>

        {error && <p style={{ color: 'red' }}>{error}</p>}
        {message && <p style={{ color: 'green' }}>{message}</p>}
      </section>

      {/* 任务列表 */}
      <section style={{ marginTop: '30px' }}>
        <h2>任务列表（{tasks.length}）</h2>
        {loading && <p>正在加载任务...</p>}
        {!loading && tasks.length === 0 && <p>目前还没有任务。</p>}

        {tasks.map((task) => (
          <div
            key={task.id}
            style={{
              marginTop: '16px',
              padding: '20px',
              border: '1px solid #888',
              borderRadius: '12px',
            }}
          >
            <h3 style={{
              textDecoration: task.status === 'completed' ? 'line-through' : 'none',
            }}>
              {task.title}
            </h3>
            <p>{task.description || '暂无描述'}</p>
            <p>
              优先级：
              {task.priority === 'high' ? '高' : task.priority === 'medium' ? '中' : '低'}
            </p>
            <p>
              状态：{task.status === 'completed' ? '已完成' : '待完成'}
            </p>
            <p>
              截止时间：{task.due_date ? formatBeijingTime(task.due_date) : '未设置'}
            </p>

            <div
              style={{
                display: 'flex',
                gap: '12px',
                marginTop: '16px',
                flexWrap: 'wrap',
              }}
            >
              <button onClick={() => handleEdit(task)}>编辑</button>
              <button onClick={() => handleToggleComplete(task)}>
                {task.status === 'completed' ? '恢复任务' : '标记完成'}
              </button>
              <button
                onClick={() => { setReminderTaskId(task.id); setReminderTime('') }}
                style={{
                  backgroundColor: '#ffc107',
                  color: 'black',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                🔔 提醒
              </button>
              <button
                onClick={() => handleDelete(task.id)}
                style={{
                  backgroundColor: '#dc3545',
                  color: 'white',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                删除任务
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* 设置提醒弹窗 */}
      {reminderTaskId !== null && (
        <div style={{
          position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          background: 'white', border: '1px solid #888', borderRadius: '8px',
          padding: '24px', zIndex: 100, boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
          minWidth: '300px',
        }}>
          <h3 style={{ marginTop: 0 }}>设置提醒</h3>
          <p style={{ fontSize: '14px', color: '#666' }}>
            任务 ID：{reminderTaskId}
          </p>
          <input
            type="datetime-local"
            value={reminderTime}
            onChange={(e) => setReminderTime(e.target.value)}
            style={{ display: 'block', width: '100%', padding: '8px', margin: '12px 0', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button onClick={() => setReminderTaskId(null)}>取消</button>
            <button
              onClick={() => handleCreateReminder(reminderTaskId)}
              style={{
                backgroundColor: '#007bff',
                color: 'white',
                border: 'none',
                padding: '6px 16px',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              确定
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

export default App
