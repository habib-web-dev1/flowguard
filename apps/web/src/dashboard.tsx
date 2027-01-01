import { useEffect, useState } from 'react'
import type { WorkspaceAccess } from '@flowguard/shared'
import { Card } from './components/ui/card'

export function Dashboard() {
  const [workspace, setWorkspace] = useState<WorkspaceAccess>()
  const [message, setMessage] = useState('Checking workspace access…')

  useEffect(() => {
    const controller = new AbortController()
    async function check() {
      const id = location.pathname.split('/')[2]
      const response = await fetch('/api/workspaces' + (id ? '/' + id : ''), {
        signal: controller.signal, cache: 'no-store',
      })
      if (response.status === 401) return location.replace('/account')
      if (response.status === 404) return setMessage('No workspace available for this account.')
      if (!response.ok) throw new Error()
      setWorkspace(await response.json())
    }
    void check().catch(() => setMessage('Unable to check workspace access.'))
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => {
      controller.abort()
      window.removeEventListener('pageshow', restore)
    }
  }, [])

  return <main className="mx-auto max-w-lg px-5 py-16">
    <Card className="space-y-4">
      <h1 className="text-3xl">Dashboard</h1>
      <p role="status" className="wrap-anywhere">
        {workspace ? <><strong>{workspace.name}</strong> · {workspace.role}</> : message}
      </p>
      <a className="inline-block font-semibold text-primary underline" href="/account">Back to account</a>
    </Card>
  </main>
}
