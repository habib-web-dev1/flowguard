import { desc, sql } from 'drizzle-orm'
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, unique, uniqueIndex } from 'drizzle-orm/sqlite-core'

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

export const rules = sqliteTable('rules', {
  projectId: text('project_id').notNull().references(() => projects.id),
  id: text('id').notNull(),
  version: integer('version').notNull().default(1),
  triggerEvent: text('trigger_event').notNull(),
  expectedEvent: text('expected_event').notNull(),
  timeoutSeconds: integer('timeout_seconds').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  action: text('action', { enum: ['open_incident'] }).notNull().default('open_incident'),
  createdBy: text('created_by'),
  createdAt: date('created_at').notNull(),
}, t => [
  primaryKey({ columns: [t.projectId, t.id, t.version] }),
  check('rule_version', sql`${t.version} > 0`),
  check('rule_trigger', sql`length(trim(${t.triggerEvent})) > 0`),
  check('rule_expected', sql`length(trim(${t.expectedEvent})) > 0`),
  check('rule_timeout', sql`${t.timeoutSeconds} > 0`),
  check('rule_enabled', sql`${t.enabled} in (0, 1)`),
  check('rule_action', sql`${t.action} = 'open_incident'`),
])

export const pendingChecks = sqliteTable('pending_checks', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  ruleId: text('rule_id').notNull(),
  ruleVersion: integer('rule_version').notNull(),
  triggerEventId: text('trigger_event_id').notNull(),
  dueAt: date('due_at').notNull(),
  status: text('status', { enum: ['pending', 'matched', 'failed'] }).notNull().default('pending'),
  createdAt: date('created_at').notNull(),
}, t => [
  foreignKey({ columns: [t.projectId, t.ruleId, t.ruleVersion], foreignColumns: [rules.projectId, rules.id, rules.version] }),
  foreignKey({ columns: [t.projectId, t.triggerEventId], foreignColumns: [events.projectId, events.eventId] }),
  unique().on(t.projectId, t.ruleId, t.triggerEventId),
  unique().on(t.projectId, t.id, t.status),
  check('check_status', sql`${t.status} in ('pending', 'matched', 'failed')`),
  index('pending_checks_due_idx').on(t.dueAt, t.id).where(sql`${t.status} = 'pending'`),
  index('pending_checks_trigger_idx').on(t.projectId, t.triggerEventId),
])

export const incidents = sqliteTable('incidents', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  checkId: text('check_id').notNull().unique(),
  checkStatus: text('check_status', { enum: ['failed'] }).notNull().default('failed'),
  openedAt: date('opened_at').notNull(),
}, t => [
  check('incident_failure', sql`${t.checkStatus} = 'failed'`),
  foreignKey({ columns: [t.projectId, t.checkId, t.checkStatus],
    foreignColumns: [pendingChecks.projectId, pendingChecks.id, pendingChecks.status] }),
  index('incidents_project_idx').on(t.projectId, t.openedAt),
])
