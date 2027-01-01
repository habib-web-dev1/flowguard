import { createAuth, googleCredentials, validCode, type Bindings } from './auth'
import { accessibleWorkspaces, isDatabaseReady } from '@flowguard/database'
import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import type { HealthResponse, WorkspaceAccess } from '@flowguard/shared'

type Api = { Bindings: Bindings, Variables: { workspace: WorkspaceAccess } }
const app = new Hono<Api>()

const requireWorkspace = createMiddleware<Api>(async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  const env = c.env
  if (!env?.DB || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) {
    return c.json({ message: 'Authentication unavailable' }, 503)
  }
  const session = await createAuth(env).api.getSession({ headers: c.req.raw.headers })
  if (!session) return c.json({ message: 'Sign in required' }, 401)
  const id = c.req.path === '/api/workspaces' ? undefined : c.req.param('workspaceId')
  if (id === undefined && c.req.path !== '/api/workspaces') return c.notFound()
  const query = accessibleWorkspaces(env.DB, session.user.id, id)
  if (id === undefined && c.req.method === 'GET' && c.req.query('list') === '1') {
    return c.json(await query.all())
  }
  const workspace = await query.limit(1).get()
  if (!workspace) return c.json({ message: 'Workspace unavailable' }, 404)
  c.set('workspace', workspace)
  await next()
})

app.use('/api/workspaces', requireWorkspace)
app.use('/api/workspaces/:workspaceId/*', requireWorkspace)
app.get('/api/workspaces', c => c.json(c.get('workspace')))
app.get('/api/workspaces/:workspaceId', c => c.json(c.get('workspace')))

app.get('/api/health', (c) => c.json({ status: 'ok' } satisfies HealthResponse))

app.get('/api/ready', async (c) => {
  c.header('Cache-Control', 'no-store')
  try {
    if (c.env?.DB && await isDatabaseReady(c.env.DB)) {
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
export default app
