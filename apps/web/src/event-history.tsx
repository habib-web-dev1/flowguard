import { useRef, useState, useSyncExternalStore } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { HistoryPage, TimelinePage } from '@flowguard/shared'
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'

function utc(time: number) {
  return new Date(time).toISOString().replace('T', ' ').replace('Z', '')
}

function subscribeVisibility(change: () => void) {
  document.addEventListener('visibilitychange', change)
  return () => document.removeEventListener('visibilitychange', change)
}

function TransactionTimeline({ project, referenceId, back }: {
  project: string, referenceId: string, back: () => void
}) {
  const { data, error, hasNextPage, fetchNextPage, isFetching, refetch } = useInfiniteQuery({
    queryKey: ['timeline', project, referenceId],
    initialPageParam: '',
    getNextPageParam: (page: TimelinePage) => page.next,
    retry: false,
    gcTime: 0,
    queryFn: async ({ pageParam, signal }): Promise<TimelinePage> => {
      const query = new URLSearchParams({ referenceId })
      if (pageParam) query.set('cursor', pageParam)
      const response = await fetch(project + '/timeline?' + query, { signal, cache: 'no-store' })
      if (response.status === 401) location.replace('/account')
      if (!response.ok) throw new Error('Unable to load this timeline. Check your project access.')
      return response.json()
    },
  })
  const events = data?.pages.flatMap(page => page.events) ?? []
  return <Card className="space-y-4">
    <Button autoFocus variant="outline" onClick={back}><ArrowLeft size={16} />Back to events</Button>
    <h2 className="wrap-anywhere">Transaction timeline · {referenceId}</h2>
    {error ? <div role="alert" className="space-y-3">
      <p>{error.message}</p>
      <Button onClick={() => void refetch()}>Try again</Button>
    </div> : !data ? <p role="status">Loading timeline…</p> : <>
      <p className="text-sm text-muted-foreground wrap-anywhere">{data.pages[0].project.name} · Oldest first · UTC</p>
      {!events.length && <p role="status">No events found for this reference.</p>}
      <ol className="ml-2">
        {events.map((event, index) => <li key={index}
          className="relative border-l-2 pb-6 pl-5 wrap-anywhere last:border-transparent last:pb-0">
          <span aria-hidden="true" className="absolute top-1.5 -left-[7px] size-3 rounded-full bg-primary ring-4 ring-card" />
          <strong>{event.name}</strong>
          <time className="block text-sm tabular-nums text-muted-foreground" dateTime={new Date(event.occurredAt).toISOString()}>
            {utc(event.occurredAt)}
          </time>
        </li>)}
      </ol>
      {hasNextPage && <Button variant="outline" disabled={isFetching} onClick={() => void fetchNextPage()}>
        {isFetching ? 'Loading…' : 'Show later events'}
      </Button>}
    </>}
  </Card>
}

export function EventHistory({ workspaceId, projectId }: { workspaceId: string, projectId: string }) {
  const visible = useSyncExternalStore(subscribeVisibility, () => !document.hidden)
  const [filters, setFilters] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const [invalid, setInvalid] = useState(false)
  const results = useRef<HTMLDivElement>(null)
  const workspace = encodeURIComponent(workspaceId)
  const project = '/api/workspaces/' + workspace + '/projects/' + encodeURIComponent(projectId)
  const [trace, setTrace] = useState<string>()

  const cursor = cursors.at(-1)
  const { data: page, error, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: ['event-history', workspaceId, projectId, filters, cursor],
    enabled: visible && !trace,
    refetchInterval: visible ? 15000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<HistoryPage> => {
      const query = new URLSearchParams(filters)
      if (cursor) query.set('cursor', cursor)
      const response = await fetch(project + '/events?' + query, { signal, cache: 'no-store' })
      if (response.status === 401) location.replace('/account')
      if (response.status === 404) throw new Error('Project unavailable. Check your workspace access.')
      if (response.status === 400) throw new Error('Check the date range and reference ID.')
      if (!response.ok) throw new Error('Unable to load events. Try refreshing.')
      return response.json()
    },
  })

  function apply(query: string) {
    setInvalid(false)
    if (query === filters && !cursor && visible) void refetch({ cancelRefetch: false })
    setFilters(query)
    setCursors([])
  }

  return <div className="space-y-5">
    <a className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
      href={'/dashboard/' + workspace + '?view=projects'}><ArrowLeft size={16} />All projects</a>
    {trace && <TransactionTimeline project={project} referenceId={trace} back={() => {
      setTrace(undefined)
      requestAnimationFrame(() => results.current?.focus())
    }} />}
    <div hidden={!!trace} className="space-y-5">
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          <p>{visible ? 'Auto-refresh every 15 seconds' : 'Auto-refresh paused'}</p>
          {dataUpdatedAt > 0 && <p>Last refreshed <time dateTime={new Date(dataUpdatedAt).toISOString()}>
            {utc(dataUpdatedAt).slice(0, 19)} UTC
          </time></p>}
        </div>
        <Button variant="outline" disabled={!visible || isFetching} onClick={() => void refetch()}>
          <RefreshCw size={16} className={isFetching ? 'motion-safe:animate-spin' : ''} />
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>
      <div ref={results} tabIndex={-1} className="scroll-mt-4">
      {error ? <Card role="alert">{error.message}</Card> : !page ? <Card role="status">Loading events…</Card> :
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
              <button className="min-h-11 cursor-pointer text-sm font-semibold text-primary hover:underline"
                aria-label={'Trace transaction ' + event.referenceId} onClick={() => setTrace(event.referenceId)}>
                Trace transaction →
              </button>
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
  </div>
}
