import { isDatabaseReady, type DatabaseBindings } from '@flowguard/database'
import { Hono } from 'hono'
import type { HealthResponse } from '@flowguard/shared'

const app = new Hono<{ Bindings: DatabaseBindings }>()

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

export default app
