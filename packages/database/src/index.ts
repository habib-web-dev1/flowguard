import * as schema from './schema'
export { ownerKeys, findKeyProject } from './keys'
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
  const row = await db.get<{ ready: number }>(sql`
    SELECT count(*) = 4 AND EXISTS (SELECT 1 FROM pragma_table_info('rules') WHERE name = 'created_by') AS ready FROM sqlite_master
    WHERE (type = 'table' AND name IN ('rules', 'pending_checks', 'incidents'))
       OR (type = 'index' AND name = 'pending_checks_due_idx')`)
  return row?.ready === 1
}

export function ruleDraft(binding: D1Database, workspaceId: string, projectId: string, actor: string) {
  const db = connectDatabase(binding)
  const scope = sql`p.id = ${projectId} AND p.workspace_id = ${workspaceId} AND p.archived_at IS NULL`
  return {
    read: () => db.get<{
      projectName: string, version: number, triggerEvent: string | null,
      expectedEvent: string | null, timeoutMinutes: number | null
    }>(sql`
      SELECT p.name AS projectName, coalesce(r.version, 0) AS version,
        r.trigger_event AS triggerEvent, r.expected_event AS expectedEvent,
        r.timeout_seconds / 60 AS timeoutMinutes
      FROM projects p LEFT JOIN rules r ON r.project_id = p.id AND r.id = 'checkout'
      WHERE ${scope} ORDER BY r.version DESC LIMIT 1`),
    save: (draft: { version: number, triggerEvent: string, expectedEvent: string, timeoutMinutes: number }) =>
      db.get<{ version: number }>(sql`
        INSERT INTO rules (project_id, id, version, trigger_event, expected_event,
                           timeout_seconds, enabled, action, created_at, created_by)
        SELECT p.id, 'checkout', ${draft.version + 1}, ${draft.triggerEvent}, ${draft.expectedEvent},
               ${draft.timeoutMinutes * 60}, 0, 'open_incident', ${Date.now()}, ${actor}
        FROM projects p JOIN memberships m ON m.workspace_id = p.workspace_id
        WHERE ${scope} AND m.user_id = ${actor} AND m.role IN ('owner', 'editor')
          AND coalesce((SELECT max(version) FROM rules WHERE project_id = p.id AND id = 'checkout'), 0) = ${draft.version}
        RETURNING version`),
  }
}
export function firstWorkspace(binding: D1Database, userId: string) {
  const now = Date.now()
  return connectDatabase(binding).get<{ id: string }>(sql`
    INSERT INTO workspaces (id, name, owner_id, created_at, updated_at)
    SELECT ${crypto.randomUUID()}, 'My workspace', ${userId}, ${now}, ${now}
    WHERE NOT EXISTS (SELECT 1 FROM memberships WHERE user_id = ${userId})
    RETURNING id`)
}

export function workspaceProjects(binding: D1Database, workspaceId: string, userId: string) {
  const db = connectDatabase(binding)
  const member = sql`SELECT 1 FROM memberships WHERE workspace_id = ${workspaceId} AND user_id = ${userId}`
  const writable = sql`EXISTS (${member} AND role IN ('owner','editor'))`
  const active = sql`workspace_id = ${workspaceId} AND archived_at IS NULL`
  type Row = { id: string, name: string }
  return {
    list: (after: string) => db.all<Row>(sql`
      SELECT id, name FROM projects WHERE ${active} AND id > ${after} AND EXISTS (${member})
      ORDER BY id LIMIT 51`),
    create(name: string) {
      const now = Date.now()
      return db.get<Row>(sql`
        INSERT INTO projects (id, workspace_id, name, created_at, updated_at)
        SELECT ${crypto.randomUUID()}, ${workspaceId}, ${name}, ${now}, ${now}
        WHERE ${writable} RETURNING id, name`)
    },
    update(id: string, name?: string) {
      const now = Date.now()
      const change = name === undefined ? sql`archived_at = ${now}` : sql`name = ${name}`
      return db.get<Row>(sql`
        UPDATE projects SET ${change}, updated_at = ${now}
        WHERE ${active} AND id = ${id} AND ${writable} RETURNING id, name`)
    },
  }
}

// Only read the stored payload after a skipped insert, using the current key scope.
export function existingEvent(binding: D1Database, digest: string, eventId: string) {
  return connectDatabase(binding).get<{
    name: string, referenceId: string, occurredAt: number, metadata: string
  }>(sql`
    SELECT e.name, e.reference_id AS referenceId, e.occurred_at AS occurredAt, e.metadata
    FROM project_keys k JOIN projects p ON p.id = k.project_id
    JOIN events e ON e.project_id = p.id AND e.event_id = ${eventId}
    WHERE k.digest = ${digest} AND p.archived_at IS NULL`)
}

// Resolve the active project and write in one statement so revocation cannot race the insert.
export function ingestEvent(binding: D1Database, digest: string,
  event: { eventId: string, name: string, referenceId: string, timestamp: string, metadata: object }) {
  return connectDatabase(binding).get<{ eventId: string }>(sql`
    INSERT INTO events (project_id, event_id, name, reference_id, occurred_at, received_at, metadata)
    SELECT p.id, ${event.eventId}, ${event.name}, ${event.referenceId},
      ${Date.parse(event.timestamp)}, ${Date.now()}, ${JSON.stringify(event.metadata)}
    FROM project_keys k JOIN projects p ON p.id = k.project_id
    WHERE k.digest = ${digest} AND p.archived_at IS NULL
    ON CONFLICT(project_id, event_id) DO NOTHING RETURNING event_id AS eventId`)
}
export async function eventHistory(binding: D1Database, workspaceId: string, projectId: string,
  filters: { from?: string, to?: string, name?: string, referenceId?: string, cursor?: string },
  order: 'newest' | 'oldest' = 'newest') {
  const db = connectDatabase(binding)
  const project = await db.get<{ id: string, name: string }>(sql`
    SELECT id, name FROM projects WHERE id = ${projectId} AND workspace_id = ${workspaceId}
      AND archived_at IS NULL`)
  if (!project) return null
  const conditions = [sql`project_id = ${project.id}`]
  if (filters.from) conditions.push(sql`occurred_at >= ${Date.parse(filters.from)}`)
  if (filters.to) conditions.push(sql`occurred_at < ${Date.parse(filters.to) + 86400000}`)
  if (filters.referenceId) conditions.push(sql`reference_id = ${filters.referenceId}`)
  if (filters.name) conditions.push(sql`instr(lower(name), lower(${filters.name})) > 0`)
  if (filters.cursor) {
    const separator = filters.cursor.indexOf(':')
    const time = Number(filters.cursor.slice(0, separator))
    const id = filters.cursor.slice(separator + 1)
    const comparison = order === 'oldest' ? sql`>` : sql`<`
    conditions.push(sql`(occurred_at, event_id) ${comparison} (${time}, ${id})`)
  }
  const sort = order === 'oldest' ? sql`occurred_at ASC, event_id ASC` : sql`occurred_at DESC, event_id DESC`
  const rows = await db.all<{ eventId: string, name: string, referenceId: string, occurredAt: number }>(sql`
    SELECT event_id AS eventId, name, reference_id AS referenceId, occurred_at AS occurredAt
    FROM events WHERE ${sql.join(conditions, sql` AND `)}
    ORDER BY ${sort} LIMIT 26`)
  const events = rows.slice(0, 25)
  const last = events.at(-1)
  return { project, events, next: last && rows.length > events.length ? `${last.occurredAt}:${last.eventId}` : null }
}
