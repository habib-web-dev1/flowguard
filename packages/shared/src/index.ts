import { z } from 'zod'

export const nameUpdate = z.strictObject({
  name: z.string().trim().min(1, 'Enter a name.').max(80, 'Use 80 characters or fewer.')
    .regex(/^[^\p{Cc}]*$/u, 'Use a single line of text.'),
})

export type HealthResponse = {
  status: 'ok'
}

export type WorkspaceAccess = {
  id: string
  name: string
  role: 'owner' | 'editor' | 'viewer'
}
export type Project = { id: string, name: string }
export type ProjectPage = { projects: Project[], next: string | null }
export const keyChange = z.strictObject({
  action: z.enum(['issue', 'rotate', 'revoke']),
  version: z.number().int().nonnegative(),
})
export type KeyChange = z.infer<typeof keyChange>
export type KeyStatus = { active: boolean, version: number }
const identifier = z.string().max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/)
export const draftInput = z.strictObject({
  version: z.number().int().nonnegative(),
  triggerEvent: identifier,
  expectedEvent: identifier,
  timeoutMinutes: z.number().int().min(1).max(1440),
})
export type RuleDraft = z.infer<typeof draftInput> & { projectName: string }
export const eventInput = z.strictObject({
  eventId: identifier,
  name: identifier,
  referenceId: identifier,
  // D1 stores milliseconds. Reject finer precision instead of silently merging instants.
  timestamp: z.iso.datetime({ offset: true }).refine(value =>
    Number.isFinite(Date.parse(value)) && !/\.\d{4}/.test(value)),
  metadata: z.record(
    z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/),
    z.union([z.string().max(256), z.number(), z.boolean()]),
  ).refine(value => Object.keys(value).length <= 10).default({}),
}).refine(value => !JSON.stringify(value).includes('fg_live_'))

export type EventInput = z.infer<typeof eventInput>

const eventCursor = z.string().regex(/^-?\d{1,15}:[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/).optional()
export const timelineQuery = z.strictObject({ referenceId: identifier, cursor: eventCursor })
export const historyQuery = z.strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  name: z.string().trim().min(1).max(128).optional(),
  referenceId: identifier.optional(),
  cursor: eventCursor,
}).refine(q => !q.from || !q.to || q.from <= q.to)

export type HistoryPage = {
  project: Project
  events: { eventId: string, name: string, referenceId: string, occurredAt: number }[]
  next: string | null
}

export type TimelinePage = Omit<HistoryPage, 'events'> & {
  events: Pick<HistoryPage['events'][number], 'name' | 'occurredAt'>[]
}
