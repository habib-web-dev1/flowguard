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
