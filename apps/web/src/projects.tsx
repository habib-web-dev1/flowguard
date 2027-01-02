import { useEffect, useState } from 'react'
import { Archive, FolderKanban, Pencil, Plus } from 'lucide-react'
import { nameUpdate, type Project, type ProjectPage, type WorkspaceAccess } from '@flowguard/shared'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'
import { ProjectKey } from './project-key'

async function request<T>(url: string, method = 'GET', name?: string): Promise<T> {
  const response = await fetch(url, {
    method, cache: 'no-store',
    headers: name === undefined ? {} : { 'Content-Type': 'application/json' },
    body: name === undefined ? undefined : JSON.stringify({ name }),
  })
  if (response.status === 401) location.replace('/account')
  if (!response.ok) throw new Error()
  return response.json()
}

export function Projects({ workspace }: { workspace?: WorkspaceAccess }) {
  const base = '/api/workspaces/' + encodeURIComponent(workspace?.id ?? '') + '/projects'
  const [page, setPage] = useState<ProjectPage>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<Project>()
  const [keyProject, setKeyProject] = useState<Project>()
  const [archiving, setArchiving] = useState<Project>()
  const [name, setName] = useState('')
  const writable = workspace && workspace.role !== 'viewer'

  useEffect(() => {
    if (!workspace) return
    let active = true
    void request<ProjectPage>(base).then(data => {
      if (active) setPage(data)
    }).catch(() => { if (active) setError('Could not load projects.') })
    return () => { active = false }
  }, [base, workspace])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch {
      setError('Could not complete the request. Refresh to check the latest projects and your access.')
    } finally {
      setBusy(false)
    }
  }

  function start(project?: Project) {
    setError('')
    setNotice('')
    setArchiving(undefined)
    setEditing(project)
    setName(project?.name ?? '')
  }

  async function save() {
    const parsed = nameUpdate.safeParse({ name })
    if (!parsed.success) {
      setNotice('')
      setError(parsed.error.issues[0].message)
      return
    }
    const updated = editing
      ? await request<Project>(base + '/' + editing.id, 'PATCH', parsed.data.name)
      : await request<Project>(base, 'POST', parsed.data.name)
    setPage(old => old && ({ ...old, projects: editing
      ? old.projects.map(p => p.id === updated.id ? updated : p)
      : [updated, ...old.projects] }))
    start()
    setNotice(editing ? 'Project renamed.' : 'Project created.')
  }

  async function archive(project: Project) {
    await request(base + '/' + project.id + '/archive', 'POST')
    setPage(old => old && ({ ...old, projects: old.projects.filter(p => p.id !== project.id) }))
    setArchiving(undefined)
    setNotice('Project archived.')
  }

  return <div className="space-y-4">
    {keyProject && <ProjectKey project={keyProject} base={base} close={() => setKeyProject(undefined)} />}
    {!workspace && <Card className="space-y-4">
      <h2>Start with a workspace</h2>
      <p className="text-muted-foreground">Your projects will belong to this workspace. You can rename it in Settings.</p>
      <Button disabled={busy} onClick={() => run(async () => {
        const result = await request<{ id: string }>('/api/first-workspace', 'POST')
        location.replace('/dashboard/' + result.id + '?view=projects')
      })}>Create personal workspace</Button>
    </Card>}
    {writable && page && <Card>
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); void run(save) }}>
        <label htmlFor="project-name" className="font-semibold">{editing ? 'Rename project' : 'New project'}</label>
        <div className="flex flex-wrap gap-3">
          <Input id="project-name" className="min-w-0 flex-[1_1_14rem]" placeholder="Project name" disabled={busy}
            value={name} onChange={e => setName(e.target.value)} />
          <Button type="submit" disabled={busy}>{!editing && <Plus size={16} />}{editing ? 'Save name' : 'Create project'}</Button>
          {editing && <Button variant="outline" disabled={busy} onClick={() => start()}>Cancel</Button>}
        </div>
      </form>
    </Card>}
    {error && <Card role="alert" className="space-y-3"><p>{error}</p>
      <Button variant="outline" onClick={() => location.reload()}>Refresh</Button>
    </Card>}
    {notice && <p role="status" className="text-sm font-semibold text-primary">{notice}</p>}
    {workspace && !page && !error && <p role="status">Loading projects…</p>}
    {page && <Card className="divide-y px-5 py-1">
      {!page.projects.length && !page.next && <p className="py-8 text-center text-muted-foreground">No active projects in this workspace.</p>}
      {page.projects.map(project => <div key={project.id} className="flex flex-wrap items-center gap-3 py-4">
        <FolderKanban size={21} className="text-primary" />
        <h2 className="min-w-0 flex-[1_1_10rem] wrap-anywhere text-base">{project.name}</h2>
        <a className="py-3 text-sm font-semibold text-primary hover:underline"
          href={'/dashboard/' + encodeURIComponent(workspace!.id) + '?view=projects&project=' + encodeURIComponent(project.id)}>
          Event history
        </a>
          <a className="py-3 text-sm font-semibold text-primary hover:underline"
            href={'/dashboard/' + encodeURIComponent(workspace!.id) + '?view=projects&workflow=' + encodeURIComponent(project.id)}>
            {writable ? 'Rule editor' : 'View workflow'}
          </a>
        {writable && (archiving?.id === project.id
          ? <div className="w-full space-y-3">
              <p>Archive this project? Its record will be kept and hidden from active projects.</p>
              <Button disabled={busy} onClick={() => run(() => archive(project))}>Confirm archive</Button>
              <Button className="ml-2" variant="outline" disabled={busy} onClick={() => setArchiving(undefined)}>Cancel</Button>
            </div>
          : <div className="flex flex-wrap gap-2">
              {workspace?.role === 'owner' && <Button variant="outline" disabled={busy}
                onClick={() => setKeyProject(project)}>Ingestion key</Button>}
              <Button variant="outline" disabled={busy} onClick={() => {
                start(project)
                document.getElementById('project-name')?.focus()
              }}><Pencil size={15} />Rename</Button>
              <Button variant="outline" disabled={busy || !!editing} onClick={() => setArchiving(project)}>
                <Archive size={15} />Archive
              </Button>
            </div>)}
      </div>)}
      {page.next && <Button className="my-3" variant="outline" disabled={busy} onClick={() => run(async () => {
        const more = await request<ProjectPage>(base + '?after=' + encodeURIComponent(page.next!))
        const seen = new Set(page.projects.map(p => p.id))
        setPage({ projects: [...page.projects, ...more.projects.filter(p => !seen.has(p.id))], next: more.next })
      })}>Load more</Button>}
    </Card>}
  </div>
}
