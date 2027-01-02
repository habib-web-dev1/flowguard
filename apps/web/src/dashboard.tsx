import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowRight, Boxes, ChevronRight, CircleUserRound, LayoutDashboard, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'
import type { WorkspaceAccess } from '@flowguard/shared'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Settings } from './settings'
import { FolderKanban, Settings2 } from 'lucide-react'
import { Projects } from './projects'
import { EventHistory } from './event-history'

function path(id?: string) {
  return id ? '/dashboard/' + encodeURIComponent(id) : '/dashboard'
}

const directory = new URLSearchParams(location.search).get('view') === 'workspaces'
const settings = new URLSearchParams(location.search).get('view') === 'settings'
const projects = new URLSearchParams(location.search).get('view') === 'projects'
const historyId = projects && new URLSearchParams(location.search).get('project')
const RuleEditor = lazy(() => import('./rule-editor'))
const editorId = projects && new URLSearchParams(location.search).get('workflow')
const title = editorId ? 'Rule editor' : historyId ? 'Event history' : projects ? 'Projects' : settings ? 'Settings' : directory ? 'Workspaces' : 'Overview'
const requested = location.pathname.split('/')[2]
const linkStyle = 'flex items-center gap-3 rounded-md px-3 py-3 font-medium hover:bg-muted aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary'

export function Dashboard({ dark, toggle }: { dark: boolean, toggle: () => void }) {
  const [items, setItems] = useState<WorkspaceAccess[]>()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  const selected = requested ? items?.find(w => encodeURIComponent(w.id) === requested) : items?.[0]
  const overview = path(selected?.id)

  useEffect(() => {
    document.title = title + ' · FlowGuard'
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/workspaces?list=1', { signal: controller.signal, cache: 'no-store' })
      if (response.status === 401) return location.replace('/account')
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error()
      setItems(data)
    }
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => {
      controller.abort()
      window.removeEventListener('pageshow', restore)
    }
  }, [])

  function content() {
    if (failed) return <Card role="alert" className="space-y-4">
      <h2>Couldn’t load workspaces</h2>
      <Button onClick={() => location.reload()}>Try again</Button>
    </Card>
    if (!items) return <Card role="status" className="motion-safe:animate-pulse">Loading workspaces…</Card>
    if (settings) return <Settings workspace={selected} rename={name =>
      setItems(current => current?.map(w => w.id === selected?.id ? { ...w, name } : w))} />
    if (editorId && selected) return <Suspense fallback={<p role="status">Loading editor…</p>}>
      <RuleEditor workspaceId={selected.id} projectId={editorId} writable={selected.role !== 'viewer'} />
    </Suspense>
    if (historyId && selected) return <EventHistory workspaceId={selected.id} projectId={historyId} />
    if (projects && (selected || !items.length)) return <Projects key={selected?.id} workspace={selected} />
    if (!items.length) return <Card role="status" className="py-12 text-center">
      <Boxes className="mx-auto mb-4 text-primary" size={36} />
      <h2>No workspaces yet</h2>
      <p className="mt-2 text-muted-foreground">Start your own workspace or ask a workspace owner for access.</p>
      <Button asChild className="mt-6"><a href="/dashboard?view=projects">Get started with projects</a></Button>
    </Card>
    if (directory) return <Card className="divide-y p-2">
      {items.map(w => <a key={w.id} href={path(w.id)} className="flex items-center gap-3 rounded-md p-4 hover:bg-muted">
        <Boxes className="shrink-0 text-primary" />
        <span className="grow wrap-anywhere font-semibold">{w.name}</span>
        <span className="text-sm text-muted-foreground capitalize">{w.role}</span>
        <ChevronRight size={18} className="shrink-0" />
      </a>)}
    </Card>
    if (!selected) return <Card role="alert" className="space-y-4">
      <h2>Workspace unavailable</h2>
      <a href="/dashboard?view=workspaces" className="inline-block text-primary underline">Choose another workspace</a>
    </Card>
    return <Card className="space-y-5">
      <div className="flex items-center gap-4">
        <div className="rounded-xl bg-primary/10 p-3 text-primary"><Boxes /></div>
        <div className="min-w-0">
          <h2 className="wrap-anywhere">{selected.name}</h2>
          <p className="text-sm text-muted-foreground capitalize">{selected.role}</p>
        </div>
      </div>
      <a className="flex items-center gap-2 border-t pt-5 text-sm font-semibold text-primary" href={overview + '?view=workspaces'}>
        View all workspaces <ArrowRight size={16} />
      </a>
    </Card>
  }

  return <div className="min-h-dvh md:grid md:grid-cols-[16rem_minmax(0,1fr)]" onKeyDown={event => {
    if (open && event.key === 'Escape') {
      setOpen(false)
      menu.current?.focus()
    }
  }}>
    <aside className="border-b bg-card md:border-r md:border-b-0">
      <div className="flex h-18 items-center justify-between px-5">
        <a href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <ShieldCheck className="text-primary" size={28} />FlowGuard
        </a>
        <button ref={menu} className="grid size-11 place-items-center rounded-md hover:bg-muted md:hidden"
          aria-label="Navigation" aria-controls="dashboard-nav" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <div id="dashboard-nav" className={(open ? 'block' : 'hidden') + ' space-y-6 p-4 text-sm md:block'}>
        <label className="block font-semibold">Workspace
          <select className="mt-2 h-11 w-full truncate rounded-md border border-input bg-card px-2 font-normal"
            disabled={!items?.length} value={selected?.id ?? ''} onChange={e => location.assign(path(e.target.value) + (projects ? '?view=projects' : settings ? '?view=settings' : ''))}>
            {!selected && <option disabled value="">{items?.length ? 'Select workspace' : 'No workspace selected'}</option>}
            {items?.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <nav aria-label="Dashboard" className="space-y-1">
          <a href={overview} aria-current={title === 'Overview' ? 'page' : undefined} className={linkStyle}><LayoutDashboard size={18} />Overview</a>
          <a href={overview + '?view=projects'} aria-current={projects ? 'page' : undefined} className={linkStyle}><FolderKanban size={18} />Projects</a>
          <a href={overview + '?view=workspaces'} aria-current={directory ? 'page' : undefined} className={linkStyle}><Boxes size={18} />Workspaces</a>
          <a href={overview + '?view=settings'} aria-current={settings ? 'page' : undefined} className={linkStyle}><Settings2 size={18} />Settings</a>
          <a href="/account" className={linkStyle}><CircleUserRound size={18} />Account</a>
        </nav>
      </div>
    </aside>
    <div className="min-w-0">
      <header className="flex min-h-18 items-center justify-between gap-3 border-b bg-card px-5 md:px-8">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm [&_svg]:shrink-0">
          <a href="/dashboard" className="text-muted-foreground hover:underline">Dashboard</a>
          {selected && <><ChevronRight size={14} /><a className="truncate hover:underline" href={overview}>{selected.name}</a></>}
          <ChevronRight size={14} /><span aria-current="page">{title}</span>
        </nav>
        <Button className="shrink-0" size="icon" variant="outline" aria-label="Dark mode" aria-pressed={dark} onClick={toggle}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </Button>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 md:px-8">
        <h1 className="text-3xl">{title}</h1>
        {content()}
      </main>
    </div>
  </div>
}
