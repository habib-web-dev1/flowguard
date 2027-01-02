import { Account } from './account'
import { Dashboard } from './dashboard'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { HealthResponse } from '@flowguard/shared'

import './index.css'
import { Landing } from './landing'
import { Moon, Sun, ShieldCheck, ArrowRight } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'

const palette = [
  ['Primary', 'bg-primary'],
  ['Text', 'bg-foreground'],
  ['Muted', 'bg-muted-foreground'],
  ['Focus', 'bg-ring'],
  ['Surface', 'bg-muted'],
]

function Preview() {
  const [value, setValue] = useState('')
  const [preview, setPreview] = useState('demo-101')

  return (
    <Card className="flex flex-col gap-6">
      <h2>Form controls</h2>
      <form className="space-y-5" onSubmit={(event) => {
        event.preventDefault()
        setPreview(value.trim() || 'demo-101')
      }}>
        <div>
          <label htmlFor="reference" className="mb-2 block text-sm font-semibold">Order reference</label>
          <Input id="reference" placeholder="demo-101" value={value} maxLength={48}
            onChange={(event) => setValue(event.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit">Preview <ArrowRight size={16} /></Button>
          <Button variant="outline" onClick={() => {
            setValue('')
            setPreview('demo-101')
          }}>Reset</Button>
        </div>
      </form>
      <output className="mt-auto rounded-md bg-muted p-4 text-sm wrap-anywhere">
        Order reference <strong>{preview}</strong>
      </output>
    </Card>
  )
}

function DesignSystem({ dark, toggle }: { dark: boolean, toggle: () => void }) {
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

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-10">
      <header className="flex items-center gap-3 border-b py-5">
        <ShieldCheck className="text-primary" size={30} />
        <span className="mr-auto text-xl font-bold tracking-tight">FlowGuard</span>
        <span role="status" className="text-sm text-muted-foreground">{status}</span>
        <Button variant="outline" size="icon" aria-label="Dark mode" aria-pressed={dark}
          onClick={toggle}>
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </Button>
      </header>
      <main className="py-12">
        <h1 className="mb-8">Design system</h1>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="grid gap-6">
            <Card>
              <h2 className="mb-5">Color palette</h2>
              <ul className="grid grid-cols-5 gap-2">
                {palette.map(([label, color]) => (
                  <li key={label} className="text-center text-xs text-muted-foreground">
                    <div className={`mb-2 h-16 rounded-md ${color}`} />{label}
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2>Typography</h2>
              <div className="mt-4 flex flex-wrap items-center gap-5">
                <span className="text-6xl font-bold tracking-tight text-primary">Aa</span>
                <div>
                  <p className="font-semibold">Inter Variable</p>
                  <p className="text-sm text-muted-foreground">Regular · Semibold · Bold</p>
                </div>
              </div>
            </Card>
          </div>
          <Preview />
        </div>
      </main>
    </div>
  )
}

function App() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  function toggle() {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('flowguard.theme', next ? 'dark' : 'light')
    } catch {
      // The toggle still works for this page when storage is unavailable.
    }
  }

  if (location.pathname === '/account') return <Account />
  if (/^\/dashboard(?:\/|$)/.test(location.pathname)) return <Dashboard dark={dark} toggle={toggle} />
  const Page = location.pathname === '/design-system' ? DesignSystem : Landing
  return <Page dark={dark} toggle={toggle} />
}

const queryClient = new QueryClient()
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}><App /></QueryClientProvider>,
)
