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

test('trace opens the selected reference across filters and returns to the feed', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const fetchPage = vi.fn(async (url: string) => Response.json({
    project: { id: 'store', name: 'Store' }, next: null,
    events: url.includes('/timeline?') ? [
      { name: 'payment.success', occurredAt: 1000 },
      { name: 'order.confirmed', occurredAt: 2000 },
    ] : [{ eventId: 'abc', referenceId: 'demo-101', name: 'payment.success', occurredAt: 1000 }],
  }))
  vi.stubGlobal('fetch', fetchPage)
  const client = new QueryClient()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(100) })
  const click = async (label: string) => {
    const button = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes(label))
    await act(async () => button!.click())
    await settle()
  }
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <EventHistory workspaceId="team" projectId="store" />
      </QueryClientProvider>,
    ))
    await settle()
    const field = host.querySelector<HTMLInputElement>('input[name=name]')!
    field.value = 'payment'
    await click('Apply filters')
    expect(fetchPage.mock.calls.at(-1)?.[0]).toContain('events?name=payment')
    await click('Trace transaction')
    expect(fetchPage.mock.calls.at(-1)?.[0]).toBe('/api/workspaces/team/projects/store/timeline?referenceId=demo-101')
    expect(Array.from(host.querySelectorAll('ol:first-of-type strong')).filter(el => !el.closest('[hidden]'))
      .map(el => el.textContent)).toEqual(['payment.success', 'order.confirmed'])
    await click('Back to events')
    expect(field.value).toBe('payment')
    expect(field.closest('[hidden]')).toBeNull()
    expect(fetchPage.mock.calls.at(-1)?.[0]).toContain('events?name=payment')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    client.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
