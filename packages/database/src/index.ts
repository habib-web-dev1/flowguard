import * as schema from './schema'
import type { D1Database } from '@cloudflare/workers-types'
import { and, eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'

export type DatabaseBindings = { DB: D1Database }

export function connectDatabase(binding: D1Database) {
  return drizzle(binding, { schema })
}

export function accessibleWorkspaces(binding: D1Database, userId: string, id?: string) {
  const { memberships, workspaces } = schema
  return connectDatabase(binding)
    .select({ id: workspaces.id, name: workspaces.name, role: memberships.role })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(and(eq(memberships.userId, userId),
      id === undefined ? undefined : eq(memberships.workspaceId, id)))
    .orderBy(memberships.workspaceId)
}

export function updateDisplayName(binding: D1Database, userId: string, name: string) {
  const { user } = schema
  return connectDatabase(binding).update(user).set({ name, updatedAt: new Date() })
    .where(eq(user.id, userId)).returning({ name: user.name }).get()
}

export function renameWorkspace(binding: D1Database, userId: string, id: string, name: string) {
  const { workspaces } = schema
  return connectDatabase(binding).update(workspaces).set({ name, updatedAt: new Date() })
    .where(and(eq(workspaces.id, id), eq(workspaces.ownerId, userId)))
    .returning({ name: workspaces.name }).get()
}

export async function isDatabaseReady(binding: D1Database) {
  const db = connectDatabase(binding)
  const row = await db.get<{ ready: number }>(sql`SELECT 1 AS ready`)
  return row?.ready === 1
}
