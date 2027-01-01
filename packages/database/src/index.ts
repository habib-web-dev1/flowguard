import * as schema from './schema'
import type { D1Database } from '@cloudflare/workers-types'
import { and, eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'

export type DatabaseBindings = { DB: D1Database }

export function connectDatabase(binding: D1Database) {
  return drizzle(binding, { schema })
}

export function accessibleWorkspace(binding: D1Database, userId: string, id?: string) {
  const { memberships, workspaces } = schema
  return connectDatabase(binding)
    .select({ id: workspaces.id, name: workspaces.name, role: memberships.role })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(and(eq(memberships.userId, userId),
      id === undefined ? undefined : eq(memberships.workspaceId, id)))
    .orderBy(memberships.workspaceId).limit(1).get()
}

export async function isDatabaseReady(binding: D1Database) {
  const db = connectDatabase(binding)
  const row = await db.get<{ ready: number }>(sql`SELECT 1 AS ready`)
  return row?.ready === 1
}
