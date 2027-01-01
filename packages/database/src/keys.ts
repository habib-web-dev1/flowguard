import { sql } from 'drizzle-orm'
import { connectDatabase, type DatabaseBindings } from './index'

type DB = DatabaseBindings['DB']

export function findKeyProject(binding: DB, digest: string) {
  return connectDatabase(binding).get<{ projectId: string, workspaceId: string }>(sql`
    SELECT p.id AS projectId, p.workspace_id AS workspaceId
    FROM project_keys k JOIN projects p ON p.id = k.project_id
    WHERE k.digest = ${digest} AND p.archived_at IS NULL`)
}

export function ownerKeys(binding: DB, workspaceId: string, projectId: string, actor: string) {
  const db = connectDatabase(binding)
  const scope = sql`SELECT p.id FROM projects p JOIN workspaces w ON w.id = p.workspace_id
    WHERE p.id = ${projectId} AND w.id = ${workspaceId} AND w.owner_id = ${actor}
      AND p.archived_at IS NULL`
  return {
    status: () => db.get<{ active: number, version: number }>(sql`
      SELECT k.digest IS NOT NULL AS active, coalesce(k.version, 0) AS version
      FROM (${scope}) p LEFT JOIN project_keys k ON k.project_id = p.id`),
    change(version: number, issue: boolean, digest: string | null) {
      const now = Date.now()
      if (version === 0) {
        if (!issue || !digest) return
        return db.get<{ version: number }>(sql`
          INSERT INTO project_keys (project_id, digest, version, actor_id, changed_at)
          SELECT id, ${digest}, 1, ${actor}, ${now} FROM (${scope}) WHERE true
          ON CONFLICT(project_id) DO NOTHING RETURNING version`)
      }
      return db.get<{ version: number }>(sql`
        UPDATE project_keys SET digest = ${digest}, version = version + 1,
          actor_id = ${actor}, changed_at = ${now}
        WHERE project_id = (${scope}) AND version = ${version}
          AND ${issue ? sql`digest IS NULL` : sql`digest IS NOT NULL`}
        RETURNING version`)
    },
  }
}
