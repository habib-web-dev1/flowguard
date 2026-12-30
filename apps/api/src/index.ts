import { Hono } from 'hono'
import type { HealthResponse } from '@flowguard/shared'

const app = new Hono()

app.get('/api/health', (c) => c.json({ status: 'ok' } satisfies HealthResponse))

export default app
