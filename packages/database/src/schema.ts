import { desc, sql } from 'drizzle-orm'
import { check, index, integer, primaryKey, sqliteTable, text, unique, uniqueIndex } from 'drizzle-orm/sqlite-core'

const date = (name: string) => integer(name, { mode: 'timestamp_ms' })
const timestamps = () => ({
  createdAt: date('created_at').notNull(),
  updatedAt: date('updated_at').notNull(),
})

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  ...timestamps(),
})

const userId = () => text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' })

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: userId(),
  expiresAt: date('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  ...timestamps(),
}, t => [index('session_user_idx').on(t.userId), index('session_expiry_idx').on(t.expiresAt)])

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: userId(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: date('access_token_expires_at'),
  refreshTokenExpiresAt: date('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  ...timestamps(),
}, t => [unique().on(t.providerId, t.accountId), index('account_user_idx').on(t.userId)])

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: date('expires_at').notNull(),
  ...timestamps(),
}, t => [
  index('verification_identifier_idx').on(t.identifier),
  index('verification_expiry_idx').on(t.expiresAt),
])

export const workspaces = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  ...timestamps(),
}, t => [index('workspace_owner_idx').on(t.ownerId)])

export const memberships = sqliteTable('memberships', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  userId: userId(),
  role: text('role', { enum: ['owner', 'editor', 'viewer'] }).notNull(),
  createdAt: date('created_at').notNull(),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.userId] }),
  index('membership_user_idx').on(t.userId, t.workspaceId),
  uniqueIndex('membership_owner_idx').on(t.workspaceId).where(sql`${t.role} = 'owner'`),
  check('membership_role', sql`${t.role} in ('owner', 'editor', 'viewer')`),
])
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  ...timestamps(),
  archivedAt: date('archived_at'),
}, t => [
  index('projects_workspace_active_idx').on(t.workspaceId, t.archivedAt, t.id),
  check('project_name', sql`length(trim(${t.name})) between 1 and 80`),
])

const keyFields = () => ({
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  actorId: text('actor_id').notNull(),
  changedAt: date('changed_at').notNull(),
})

export const projectKeys = sqliteTable('project_keys', {
  ...keyFields(),
  digest: text('digest').unique(),
}, t => [
  primaryKey({ columns: [t.projectId] }),
  check('digest_length', sql`${t.digest} is null or length(${t.digest}) = 64`),
  check('positive_version', sql`${t.version} > 0`),
])

export const projectKeyAudit = sqliteTable('project_key_audit', {
  ...keyFields(),
  action: text('action', { enum: ['issue', 'rotate', 'revoke'] }).notNull(),
}, t => [
  primaryKey({ columns: [t.projectId, t.version] }),
  check('key_action', sql`${t.action} in ('issue','rotate','revoke')`),
])
export const events = sqliteTable('events', {
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  eventId: text('event_id').notNull(),
  name: text('name').notNull(),
  referenceId: text('reference_id').notNull(),
  occurredAt: date('occurred_at').notNull(),
  receivedAt: date('received_at').notNull(),
  metadata: text('metadata').notNull(),
}, t => [
  primaryKey({ columns: [t.projectId, t.eventId] }),
  index('events_project_time_idx').on(t.projectId, desc(t.occurredAt), desc(t.eventId)),
  index('events_project_reference_time_idx').on(t.projectId, t.referenceId, desc(t.occurredAt), desc(t.eventId)),
])
