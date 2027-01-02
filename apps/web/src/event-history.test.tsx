// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { EventHistory } from './event-history'

test('event history polls only while visible and supports manual refresh', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const fetchHistory = vi.fn(async () => Response.json({
    project: { id: 'store', name: 'Store' }, events: [], next: null,
  }))
  vi.stubGlobal('fetch', fetchHistory)
  let hidden = true
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  const visibility = (value: boolean) => act(async () => {
    hidden = value
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const client = new QueryClient()
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <EventHistory workspaceId="team" projectId="store" />
      </QueryClientProvider>,
    ))
    await tick(30000)
    expect(fetchHistory).not.toHaveBeenCalled()
    await visibility(false)
    await tick(100)
    expect(fetchHistory).toHaveBeenCalledTimes(1)
    const first = host.querySelector('time')?.dateTime
    expect(first).toBeTruthy()
    await tick(15000)
    expect(fetchHistory).toHaveBeenCalledTimes(2)
    expect(host.querySelector('time')?.dateTime).not.toBe(first)
    await visibility(true)
    await tick(45000)
    expect(fetchHistory).toHaveBeenCalledTimes(2)
    expect(host.textContent).toContain('Auto-refresh paused')
    await visibility(false)
    await tick(100)
    expect(fetchHistory).toHaveBeenCalledTimes(3)
    const refresh = Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Refresh')
    await act(async () => refresh!.click())
    await tick(100)
    expect(fetchHistory).toHaveBeenCalledTimes(4)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
