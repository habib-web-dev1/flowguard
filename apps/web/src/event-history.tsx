import { useEffect, useRef, useState } from 'react'
import type { HistoryPage } from '@flowguard/shared'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'

function utc(time: number) {
  return new Date(time).toISOString().replace('T', ' ').replace('Z', '')
}

export function EventHistory({ workspaceId, projectId }: { workspaceId: string, projectId: string }) {
  const [page, setPage] = useState<HistoryPage>()
  const [error, setError] = useState('')
  const [filters, setFilters] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const [invalid, setInvalid] = useState(false)
  const results = useRef<HTMLDivElement>(null)
  const workspace = encodeURIComponent(workspaceId)
  const base = '/api/workspaces/' + workspace + '/projects/' + encodeURIComponent(projectId) + '/events'

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setError('')
      setPage(undefined)
      const query = new URLSearchParams(filters)
      const cursor = cursors.at(-1)
      if (cursor) query.set('cursor', cursor)
      const response = await fetch(base + '?' + query, { signal: controller.signal, cache: 'no-store' })
      if (response.status === 401) return location.replace('/account')
      if (response.status === 404) return setError('Project unavailable. Check your workspace access.')
      if (response.status === 400) return setError('Check the date range and reference ID.')
      if (!response.ok) throw new Error()
      const data: HistoryPage = await response.json()
      if (!controller.signal.aborted) setPage(data)
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setError('Unable to load events. Try applying the filters again.')
    })
    return () => controller.abort()
  }, [base, filters, cursors])

  function apply(query: string) {
    setInvalid(false)
    setFilters(query)
    setCursors([])
  }

  return <div className="space-y-5">
    <a className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
      href={'/dashboard/' + workspace + '?view=projects'}><ArrowLeft size={16} />All projects</a>
    <Card>
      <form className="grid gap-4 text-sm sm:grid-cols-2 [&_input]:mt-2" onReset={() => apply('')}
        onSubmit={event => {
          event.preventDefault()
          const query = new URLSearchParams()
          for (const [key, value] of new FormData(event.currentTarget)) {
            const term = String(value).trim()
            if (term) query.set(key, term)
          }
          const from = query.get('from')
          const to = query.get('to')
          if (from && to && from > to) return setInvalid(true)
          apply(query.toString())
        }}>
        <label>Event name<Input name="name" type="search" maxLength={128} placeholder="Search by name" /></label>
        <label>Reference ID<Input name="referenceId" maxLength={128} placeholder="Exact match" /></label>
        <label className="min-w-0">From (UTC)<Input className="min-w-0" type="date" name="from" /></label>
        <label className="min-w-0">Through (UTC)<Input className="min-w-0" type="date" name="to" /></label>
        {invalid && <p role="alert" className="sm:col-span-2">Start date must be on or before the end date.</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit">Apply filters</Button>
          <Button variant="outline" type="reset">Clear</Button>
        </div>
      </form>
    </Card>
    <div ref={results} tabIndex={-1} className="scroll-mt-4">
    {error ? <Card role="alert">{error}</Card> : !page ? <Card role="status">Loading events…</Card> :
      <Card className="space-y-4">
        <h2 className="wrap-anywhere">{page.project.name}</h2>
        <p role="status" className="text-sm text-muted-foreground">
          {page.events.length ? 'Page ' + (cursors.length + 1) + ' · Newest first · UTC'
            : filters ? 'No events match these filters.' : 'No events yet.'}
        </p>
        <ol className="divide-y">
          {page.events.map(event => <li key={event.eventId} className="space-y-1 py-4 wrap-anywhere">
            <div className="flex flex-wrap justify-between gap-1">
              <strong>{event.name}</strong>
              <time className="text-sm text-muted-foreground tabular-nums" dateTime={new Date(event.occurredAt).toISOString()}>
                {utc(event.occurredAt)}
              </time>
            </div>
            <p className="text-sm">Reference · {event.referenceId}</p>
            <p className="font-mono text-xs text-muted-foreground">Event ID · {event.eventId}</p>
          </li>)}
        </ol>
        {(cursors.length > 0 || page.next) && <nav aria-label="Event pages" className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" disabled={!cursors.length} onClick={() => {
            results.current?.focus()
            setCursors(cursors.slice(0, -1))
          }}>
            <ArrowLeft size={16} />Previous
          </Button>
          <Button disabled={!page.next} onClick={() => {
            results.current?.focus()
            if (page.next) setCursors([...cursors, page.next])
          }}>
            Next<ArrowRight size={16} />
          </Button>
        </nav>}
      </Card>}
    </div>
  </div>
}
