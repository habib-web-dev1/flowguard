export type HealthResponse = {
  status: 'ok'
}

export type WorkspaceAccess = {
  id: string
  name: string
  role: 'owner' | 'editor' | 'viewer'
}
