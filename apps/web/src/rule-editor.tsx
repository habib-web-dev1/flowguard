import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Background, MarkerType, ReactFlow, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowLeft, BellRing, CircleCheck, Timer, Zap } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { draftInput, type RuleDraft } from '@flowguard/shared'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'
import { Button } from './components/ui/button'

type Fields = Pick<RuleDraft, 'triggerEvent' | 'timeoutMinutes' | 'expectedEvent'>
const edges = [0, 1, 2].map(i => ({
  id: String(i), source: String(i), target: String(i + 1), type: 'straight',
  style: { stroke: 'var(--primary)', strokeWidth: 2 },
  markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--primary)' },
}))

function Preview({ triggerEvent, timeoutMinutes, expectedEvent }: Fields) {
  const nodes = useMemo<Node[]>(() => {
    const steps = [
      { title: 'Trigger', value: triggerEvent, icon: Zap },
      { title: 'Wait up to', value: timeoutMinutes > 0 ? timeoutMinutes + (timeoutMinutes === 1 ? ' minute' : ' minutes') : '', icon: Timer },
      { title: 'Expected event', value: expectedEvent, icon: CircleCheck },
      { title: 'If missing', value: 'Open incident', icon: BellRing },
    ]
    return steps.map(({ title, value, icon: Icon }, i) => ({
      id: String(i), type: i === 0 ? 'input' : i === 3 ? 'output' : 'default',
      position: { x: 0, y: i * 116 },
      style: { width: 248, height: 78, padding: 0, background: 'var(--card)', color: 'var(--foreground)',
        border: '1px solid var(--input)', borderRadius: 12, boxShadow: '0 3px 8px #0001' },
      data: { label: <div className="flex h-full items-center gap-3 px-4 text-left">
        <span className="rounded-md bg-primary/10 p-2 text-primary"><Icon size={18} /></span>
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">{i + 1} · {title}</div>
          <div title={value} className="mt-1 truncate text-sm font-semibold">{value || '—'}</div>
        </div>
      </div> },
    }))
  }, [triggerEvent, timeoutMinutes, expectedEvent])
  return <div aria-hidden="true" className="h-[490px] min-w-0 overflow-hidden rounded-xl border bg-muted/50">
    <ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
      nodesFocusable={false} edgesFocusable={false} panOnDrag={false} zoomOnScroll={false}
      zoomOnDoubleClick={false} zoomOnPinch={false} preventScrolling={false}>
      <Background gap={18} color="var(--input)" />
    </ReactFlow>
  </div>
}

function DraftForm({ draft, url, writable }: { draft: RuleDraft, url: string, writable: boolean }) {
  const [version, setVersion] = useState(draft.version)
  const [message, setMessage] = useState('')
  const { register, handleSubmit, watch, reset, formState: { isSubmitting, isDirty } } = useForm<Fields>({
    defaultValues: { triggerEvent: draft.triggerEvent, expectedEvent: draft.expectedEvent, timeoutMinutes: draft.timeoutMinutes },
  })
  async function save(fields: Fields) {
    const result = draftInput.safeParse({ ...fields, version })
    if (!result.success) {
      setMessage('Use event names such as payment.success and a whole number of minutes from 1 to 1440.')
      return
    }
    try {
      const response = await fetch(url, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result.data),
      })
      if (response.status === 401) return location.replace('/account')
      if (response.status === 409) return setMessage('Another edit was saved. Reload to see the latest draft.')
      if (!response.ok) throw new Error()
      setVersion((await response.json()).version)
      reset(fields)
      setMessage('Draft saved.')
    } catch {
      setMessage('Could not save. Check your access and try again.')
    }
  }
  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <Card className="min-w-0 space-y-4">
      <h2 className="wrap-anywhere">{draft.projectName}</h2>
      <p className="text-sm text-muted-foreground">Draft only. Saving does not start monitoring.</p>
      <form className="space-y-4 text-sm [&_label]:block [&_input]:mt-2" onChange={() => setMessage('')}
        onSubmit={handleSubmit(save)}>
        <fieldset disabled={!writable || isSubmitting} className="min-w-0 space-y-4">
          <legend className="sr-only">Workflow steps</legend>
          <label>Trigger event<Input required maxLength={128} {...register('triggerEvent')} /></label>
          <label>Wait time in minutes<Input type="number" min={1} max={1440} step={1} required
            {...register('timeoutMinutes', { valueAsNumber: true })} /></label>
          <label>Expected event<Input required maxLength={128} {...register('expectedEvent')} /></label>
          <p className="rounded-md bg-muted p-3">If the expected event is missing, open an incident.</p>
          {writable && <Button type="submit" disabled={!isDirty && version > 0}>{isSubmitting ? 'Saving…' : 'Save draft'}</Button>}
        </fieldset>
        <p role="status">{!writable ? 'Read-only access' : message || (isDirty ? 'Unsaved changes' : version ? 'Saved draft' : 'New draft')}</p>
      </form>
    </Card>
    <Preview {...watch()} />
  </div>
}

export default function RuleEditor({ workspaceId, projectId, writable }: {
  workspaceId: string, projectId: string, writable: boolean
}) {
  const workspace = encodeURIComponent(workspaceId)
  const url = '/api/workspaces/' + workspace + '/projects/' + encodeURIComponent(projectId) + '/rule-draft'
  const { data, error } = useQuery({
    queryKey: ['rule-draft', workspaceId, projectId], retry: false, gcTime: 0, staleTime: Infinity,
    queryFn: async ({ signal }): Promise<RuleDraft> => {
      const response = await fetch(url, { signal, cache: 'no-store' })
      if (response.status === 401) location.replace('/account')
      if (!response.ok) throw new Error('Could not load the workflow. Check project access.')
      return response.json()
    },
  })
  return <div className="space-y-5">
    <a className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
      href={'/dashboard/' + workspace + '?view=projects'}><ArrowLeft size={16} />All projects</a>
    {error ? <Card role="alert">{error.message}</Card> : data
      ? <DraftForm draft={data} url={url} writable={writable} />
      : <p role="status">Loading workflow…</p>}
  </div>
}
