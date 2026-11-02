
import { useEffect, useState } from 'react'
import './App.css'

interface Task {
  id: number
  title: string
  description: string | null
  priority: string
  status: string
  due_date: string | null
}

function App() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // 表单数据
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')

  // 当前正在编辑的任务 ID
  // null 表示当前是新增模式
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)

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
    } finally {
      setLoading(false)
    }
  }

  // 页面首次加载时获取任务
  useEffect(() => {
    let ignore = false

    async function fetchTasks() {
      try {
        const response = await fetch('/api/tasks/?user_id=1')

        if (!response.ok) {
          throw new Error('获取任务列表失败')
        }

        const data: Task[] = await response.json()

        if (!ignore) {
          setTasks(data)
          setError('')
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : '获取任务失败')
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    fetchTasks()

    return () => {
      ignore = true
    }
  }, [])

  // 点击编辑按钮，将任务信息填入表单
  function handleEdit(task: Task) {
    setEditingTaskId(task.id)
    setTitle(task.title)
    setDescription(task.description || '')
    setPriority(task.priority)

    if (task.due_date) {
      const date = new Date(task.due_date)
      const localDate = new Date(
        date.getTime() - date.getTimezoneOffset() * 60000
      )
      setDueDate(localDate.toISOString().slice(0, 16))
    } else {
      setDueDate('')
    }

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
        due_date: dueDate
          ? new Date(dueDate).toISOString()
          : null,
        ...(editingTaskId === null
          ? {
              category_id: null,
              user_id: 1,
            }
          : {}),
      }

      const response = await fetch(
        editingTaskId !== null
          ? `/api/tasks/${editingTaskId}?user_id=1`
          : '/api/tasks/',
        {
          method: editingTaskId !== null ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(taskData),
        }
      )

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || '提交任务失败')
      }

      const wasEditing = editingTaskId !== null

      // 清空表单
      setTitle('')
      setDescription('')
      setPriority('medium')
      setDueDate('')
      setEditingTaskId(null)

      setMessage(
        wasEditing ? '任务修改成功！' : '任务创建成功！'
      )

      // 重新获取任务列表
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  // 切换任务完成状态
  async function handleToggleComplete(task: Task) {
    const newStatus =
      task.status === 'completed' ? 'pending' : 'completed'

    try {
      const response = await fetch(
        `/api/tasks/${task.id}?user_id=1`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      )

      if (!response.ok) {
        throw new Error('修改任务状态失败')
      }

      setMessage(
        newStatus === 'completed'
          ? '任务已完成！'
          : '任务已恢复为待完成！'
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
      const response = await fetch(
        `/api/tasks/${taskId}?user_id=1`,
        {
          method: 'DELETE',
        }
      )

      if (!response.ok) {
        throw new Error('删除任务失败')
      }

      setMessage('任务删除成功！')
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除任务失败')
    }
  }

  return (
    <main
      style={{
        maxWidth: '800px',
        margin: '40px auto',
        padding: '24px',
        textAlign: 'left',
      }}
    >
      <h1 style={{ textAlign: 'center' }}>
        智能待办与日程助手
      </h1>

      <p style={{ textAlign: 'center' }}>
        我的任务
      </p>

      {/* 新增任务或编辑任务表单 */}
      <section
        style={{
          marginTop: '30px',
          padding: '24px',
          border: '1px solid #888',
          borderRadius: '12px',
        }}
      >
        <h2>
          {editingTaskId !== null ? '编辑任务' : '新增任务'}
        </h2>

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
              <button
                type="button"
                onClick={handleCancelEdit}
              >
                取消编辑
              </button>
            )}
          </div>
        </form>

        {error && (
          <p style={{ color: 'red' }}>
            {error}
          </p>
        )}

        {message && (
          <p style={{ color: 'green' }}>
            {message}
          </p>
        )}
      </section>

      {/* 任务列表 */}
      <section style={{ marginTop: '30px' }}>
        <h2>
          任务列表（{tasks.length}）
        </h2>

        {loading && (
          <p>正在加载任务...</p>
        )}

        {!loading && tasks.length === 0 && (
          <p>目前还没有任务。</p>
        )}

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
            <h3
              style={{
                textDecoration:
                  task.status === 'completed'
                    ? 'line-through'
                    : 'none',
              }}
            >
              {task.title}
            </h3>

            <p>
              {task.description || '暂无描述'}
            </p>

            <p>
              优先级：
              {task.priority === 'high'
                ? '高'
                : task.priority === 'medium'
                  ? '中'
                  : '低'}
            </p>

            <p>
              状态：
              {task.status === 'completed'
                ? '已完成'
                : '待完成'}
            </p>

            <p>
              截止时间：
              {task.due_date
                ? new Date(task.due_date).toLocaleString()
                : '未设置'}
            </p>

            {/* 任务操作按钮 */}
            <div
              style={{
                display: 'flex',
                gap: '12px',
                marginTop: '16px',
                flexWrap: 'wrap',
              }}
            >
              <button
                onClick={() => handleEdit(task)}
              >
                编辑
              </button>

              <button
                onClick={() => handleToggleComplete(task)}
              >
                {task.status === 'completed'
                  ? '恢复任务'
                  : '标记完成'}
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
    </main>
  )
}

export default App
