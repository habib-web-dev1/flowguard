import * as schema from './schema'
import type { D1Database } from '@cloudflare/workers-types'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'

export type DatabaseBindings = { DB: D1Database }

export function connectDatabase(binding: D1Database) {
  return drizzle(binding, { schema })
}

export async function isDatabaseReady(binding: D1Database) {
  const db = connectDatabase(binding)
  const row = await db.get<{ ready: number }>(sql`SELECT 1 AS ready`)
  return row?.ready === 1
}
