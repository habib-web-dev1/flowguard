import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { HealthResponse } from '@flowguard/shared'

function App() {
  const [status, setStatus] = useState('Checking API...')

  useEffect(() => {
    async function checkHealth() {
      try {
        const response = await fetch('/api/health')
        const health: HealthResponse = await response.json()
        setStatus(response.ok && health.status === 'ok' ? 'API connected' : 'API unavailable')
      } catch {
        setStatus('API unavailable')
      }
    }
    void checkHealth()
  }, [])

  return <main><h1>FlowGuard</h1><p role="status">{status}</p></main>
}

createRoot(document.getElementById('root')!).render(<App />)
