
import { useEffect, useState } from 'react'
import './App.css'

function App() {
  const [backendStatus, setBackendStatus] = useState('检测中...')
  const [backendMessage, setBackendMessage] = useState('')

  useEffect(() => {
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) {
          throw new Error('后端请求失败')
        }
        return response.json()
      })
      .then((data) => {
        setBackendStatus(data.status === 'ok' ? '连接成功' : '状态异常')
        setBackendMessage(JSON.stringify(data))
      })
      .catch((error) => {
        setBackendStatus('连接失败')
        setBackendMessage(error.message)
      })
  }, [])

  return (
    <main style={{ maxWidth: '600px', margin: '80px auto', padding: '24px' }}>
      <h1>智能待办与日程助手</h1>
      <p>前后端连接测试</p>

      <div style={{
        marginTop: '30px',
        padding: '20px',
        border: '1px solid #ddd',
        borderRadius: '12px'
      }}>
        <h2>后端连接状态</h2>
        <p>
          状态：
          <strong>{backendStatus}</strong>
        </p>
        <p>接口返回：{backendMessage || '等待后端响应...'}</p>
      </div>
    </main>
  )
}

export default App
