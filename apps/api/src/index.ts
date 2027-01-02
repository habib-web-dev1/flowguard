import { createAuth, googleCredentials, validCode, type Bindings } from './auth'
import { generateKey, projectKeyDigest } from './keys'
import { eventHistory, existingEvent, ingestEvent, ownerKeys, ruleDraft } from '@flowguard/database'
import { draftInput, type RuleDraft } from '@flowguard/shared'
import { eventInput, historyQuery, timelineQuery, keyChange, type EventInput, type HistoryPage, type TimelinePage } from '@flowguard/shared'
import { accessibleWorkspaces, firstWorkspace, isDatabaseReady, renameWorkspace, updateDisplayName, workspaceProjects } from '@flowguard/database'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { nameUpdate, type HealthResponse, type WorkspaceAccess } from '@flowguard/shared'

type Api = { Bindings: Bindings, Variables: { workspace: WorkspaceAccess, userId: string, name: string } }
const app = new Hono<Api>()

const requireSession = createMiddleware<Api>(async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  const env = c.env
  if (!env?.DB || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) {
    return c.json({ message: 'Authentication unavailable' }, 503)
  }
  const session = await createAuth(env).api.getSession({ headers: c.req.raw.headers })
  if (!session) return c.json({ message: 'Sign in required' }, 401)
  c.set('userId', session.user.id)
  await next()
})

const requireWorkspace = createMiddleware<Api>(async (c, next) => {
  const id = c.req.path === '/api/workspaces' ? undefined : c.req.param('workspaceId')
  if (id === undefined && c.req.path !== '/api/workspaces') return c.notFound()
  const query = accessibleWorkspaces(c.env.DB, c.get('userId'), id)
  if (id === undefined && c.req.method === 'GET' && c.req.query('list') === '1') {
    return c.json(await query.all())
  }
  const workspace = await query.limit(1).get()
  if (!workspace) return c.json({ message: 'Workspace unavailable' }, 404)
  c.set('workspace', workspace)
  await next()
})

app.use('/api/workspaces', requireSession, requireWorkspace)
app.use('/api/workspaces/:workspaceId/*', requireSession, requireWorkspace)
app.get('/api/workspaces', c => c.json(c.get('workspace')))
app.get('/api/workspaces/:workspaceId', c => c.json(c.get('workspace')))

const sameOrigin = createMiddleware<Api>(async (c, next) => {
  if (c.req.header('Origin') !== c.env.BETTER_AUTH_URL || new URL(c.req.url).origin !== c.env.BETTER_AUTH_URL) {
    return c.json({ message: 'Invalid origin' }, 403)
  }
  await next()
})
const validateName = createMiddleware<Api>(async (c, next) => {
  const result = nameUpdate.safeParse(await c.req.json().catch(() => null))
  if (!result.success) return c.json({ message: 'Invalid name' }, 400)
  c.set('name', result.data.name)
  await next()
})
const limit = bodyLimit({ maxSize: 2048 })
app.patch('/api/profile', requireSession, sameOrigin, limit, validateName, async c => {
  const updated = await updateDisplayName(c.env.DB, c.get('userId'), c.get('name'))
  return updated ? c.json(updated) : c.notFound()
})
app.patch('/api/workspaces/:workspaceId', sameOrigin, limit, validateName, async c => {
  const workspace = c.get('workspace')
  if (workspace.role !== 'owner') return c.json({ message: 'Owner access required' }, 403)
  const updated = await renameWorkspace(c.env.DB, c.get('userId'), workspace.id, c.get('name'))
  return updated ? c.json(updated) : c.notFound()
})

app.post('/api/first-workspace', requireSession, sameOrigin, async c => {
  const workspace = await firstWorkspace(c.env.DB, c.get('userId'))
  return workspace ? c.json(workspace, 201) : c.json({ message: 'Workspace already available' }, 409)
})

const projects = '/api/workspaces/:workspaceId/projects'
app.get(`${projects}/:id/timeline`, async c => {
  const query = timelineQuery.safeParse(c.req.query())
  if (!query.success) return c.json({ message: 'Invalid timeline reference or cursor' }, 400)
  const page = await eventHistory(c.env.DB, c.get('workspace').id, c.req.param('id'), query.data, 'oldest')
  if (!page) return c.notFound()
  return c.json({
    project: page.project,
    events: page.events.map(({ name, occurredAt }) => ({ name, occurredAt })),
    next: page.next,
  } satisfies TimelinePage)
})
app.get(`${projects}/:id/events`, async c => {
  const query = historyQuery.safeParse(c.req.query())
  if (!query.success) return c.json({ message: 'Invalid event history filters' }, 400)
  const page: HistoryPage | null = await eventHistory(c.env.DB, c.get('workspace').id, c.req.param('id'), query.data)
  return page ? c.json(page) : c.notFound()
})
const canManage = createMiddleware<Api>(async (c, next) => {
  if (c.get('workspace').role === 'viewer') return c.json({ message: 'Read-only access' }, 403)
  await next()
})
const draftRoute = `${projects}/:id/rule-draft` as const
app.get(draftRoute, async c => {
  const row = await ruleDraft(c.env.DB, c.get('workspace').id, c.req.param('id'), c.get('userId')).read()
  if (!row) return c.notFound()
  return c.json({
    projectName: row.projectName, version: row.version,
    triggerEvent: row.triggerEvent ?? 'payment.success',
    expectedEvent: row.expectedEvent ?? 'order.confirmed',
    timeoutMinutes: row.timeoutMinutes ?? 5,
  } satisfies RuleDraft)
})
app.patch(draftRoute, sameOrigin, canManage, limit, async c => {
  const parsed = draftInput.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ message: 'Invalid draft' }, 400)
  const store = ruleDraft(c.env.DB, c.get('workspace').id, c.req.param('id'), c.get('userId'))
  const saved = await store.save(parsed.data)
  if (saved) return c.json(saved)
  if (!await store.read()) return c.notFound()
  return c.json({ message: 'Draft changed. Reload before saving.' }, 409)
})
app.get(projects, async c => {
  const store = workspaceProjects(c.env.DB, c.get('workspace').id, c.get('userId'))
  const rows = await store.list(c.req.query('after') ?? '')
  return c.json({ projects: rows.slice(0, 50), next: rows.length > 50 ? rows[49].id : null })
})
app.post(projects, sameOrigin, canManage, limit, validateName, async c => {
  const store = workspaceProjects(c.env.DB, c.get('workspace').id, c.get('userId'))
  const row = await store.create(c.get('name'))
  return row ? c.json(row, 201) : c.notFound()
})
app.patch(`${projects}/:id`, sameOrigin, canManage, limit, validateName, async c => {
  const store = workspaceProjects(c.env.DB, c.get('workspace').id, c.get('userId'))
  const row = await store.update(c.req.param('id'), c.get('name'))
  return row ? c.json(row) : c.notFound()
})
app.post(`${projects}/:id/archive`, sameOrigin, canManage, async c => {
  const store = workspaceProjects(c.env.DB, c.get('workspace').id, c.get('userId'))
  const row = await store.update(c.req.param('id'))
  return row ? c.json(row) : c.notFound()
})

const keyRoute = `${projects}/:id/key` as const
// Database errors can include bound parameters. Never log or return those details.
app.onError((error, c) => error instanceof HTTPException
  ? error.getResponse() : c.json({ message: 'Request failed' }, 500))
app.use(keyRoute, async (c, next) => {
  if (c.get('workspace').role !== 'owner') return c.json({ message: 'Owner access required' }, 403)
  await next()
})
app.get(keyRoute, async c => {
  const store = ownerKeys(c.env.DB, c.get('workspace').id, c.req.param('id'), c.get('userId'))
  const status = await store.status()
  return status ? c.json({ active: !!status.active, version: status.version }) : c.notFound()
})
app.post(keyRoute, sameOrigin, limit, async c => {
  const parsed = keyChange.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ message: 'Invalid key change' }, 400)
  const { action, version } = parsed.data
  const store = ownerKeys(c.env.DB, c.get('workspace').id, c.req.param('id'), c.get('userId'))
  const issued = action === 'revoke' ? null : await generateKey()
  const changed = await store.change(version, action === 'issue', issued?.digest ?? null)
  if (!changed) return c.json({ message: 'Refresh project key status' }, 409)
  return c.json({ active: !!issued, version: changed.version, key: issued?.key })
})

function sameMetadata(stored: string, incoming: EventInput['metadata']) {
  const original: EventInput['metadata'] = JSON.parse(stored)
  const keys = Object.keys(incoming)
  return keys.length === Object.keys(original).length &&
    keys.every(key => Object.hasOwn(original, key) && original[key] === incoming[key])
}

app.post('/api/events', bodyLimit({
  maxSize: 8192,
  onError: c => c.json({ message: 'Event exceeds 8192 bytes' }, 413),
}), async c => {
  c.header('Cache-Control', 'no-store')
  const bearer = /^Bearer (\S+)$/i.exec(c.req.header('Authorization') ?? '')
  const hash = bearer && await projectKeyDigest(bearer[1])
  const unauthorized = () => c.json({ message: 'Invalid project key' }, 401)
  if (!hash) return unauthorized()
  if (c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return c.json({ message: 'Expected application/json' }, 415)
  }
  const parsed = eventInput.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ message: 'Invalid event' }, 400)
  const event = parsed.data
  const saved = await ingestEvent(c.env.DB, hash, event)
  if (saved) return c.json(saved, 201)
  const original = await existingEvent(c.env.DB, hash, event.eventId)
  if (!original) return unauthorized()
  if (original.name !== event.name || original.referenceId !== event.referenceId ||
      original.occurredAt !== Date.parse(event.timestamp) || !sameMetadata(original.metadata, event.metadata)) {
    return c.json({ message: 'Event ID already used with different data' }, 409)
  }
  return c.json({ eventId: event.eventId, duplicate: true }, 200)
})

app.get('/api/health', (c) => c.json({ status: 'ok' } satisfies HealthResponse))

app.get('/api/ready', async (c) => {
  c.header('Cache-Control', 'no-store')
  try {
    if (c.env?.DB && await isDatabaseReady(c.env.DB)) {
      c.header('X-FlowGuard-Schema', '0007')
      return c.json({ status: 'ok' } satisfies HealthResponse)
    }
  } catch {
    // Keep database errors and binding details out of public responses.
  }
  return c.json({ status: 'unavailable' }, 503)
})

app.get('/api/auth/providers', c => {
  c.header('Cache-Control', 'no-store')
  const google = Boolean(c.env && googleCredentials(c.env))
  return c.json({ google, googleInvites: google && Boolean(c.env.GOOGLE_TESTER_EMAIL?.trim()) })
})

const social = '/api/auth/sign-in/social'
const link = '/api/auth/link-social'
const callback = '/api/auth/callback/google'
const signup = '/api/auth/sign-up/email'
app.on(['GET', 'POST'], [
  social, link, callback, signup, '/api/auth/sign-in/email', '/api/auth/sign-out', '/api/auth/get-session',
], async c => {
  const env = c.env
  if (!env?.DB || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) {
    return c.json({ message: 'Authentication unavailable' }, 503)
  }
  const url = new URL(c.req.url)
  if (url.origin !== env.BETTER_AUTH_URL ||
      (c.req.method === 'POST' && c.req.header('Origin') !== url.origin)) {
    return c.json({ message: 'Invalid origin' }, 403)
  }
  if (url.pathname !== c.req.path) return c.notFound()
  if (url.pathname === signup && !await validCode(c.req.header('X-Demo-Code') ?? '', env.DEMO_CODE_HASH)) {
    return c.json({ message: 'A valid tester code is required' }, 403)
  }
  if ([social, link, callback].includes(url.pathname)) {
    if (!googleCredentials(env)) return c.notFound()
    if (url.pathname === callback) {
      if (c.req.method !== 'GET') return c.notFound()
    } else {
      if (c.req.method !== 'POST') return c.notFound()
      // Accept only the redirect flow with server-controlled destinations.
      const headers = new Headers(c.req.raw.headers)
      headers.delete('content-length')
      headers.set('content-type', 'application/json')
      url.search = ''
      return createAuth(env).handler(new Request(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider: 'google',
          callbackURL: '/account',
          errorCallbackURL: '/account?google=failed',
          disableRedirect: true,
        }),
      }))
    }
  }
  return createAuth(env, url.pathname === signup).handler(c.req.raw)
})

export { isInvitedGoogleUser } from './auth'
export { verifyProjectKey } from './keys'
export default app
