import { findKeyProject, type DatabaseBindings } from '@flowguard/database'

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

async function digest(key: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))))
}

export async function generateKey() {
  const key = 'fg_live_' + hex(crypto.getRandomValues(new Uint8Array(32)))
  return { key, digest: await digest(key) }
}

export async function projectKeyDigest(key: string) {
  if (!/^fg_live_[0-9a-f]{64}$/.test(key)) return null
  return digest(key)
}

export async function verifyProjectKey(db: DatabaseBindings['DB'], key: string) {
  const hash = await projectKeyDigest(key)
  return hash ? await findKeyProject(db, hash) ?? null : null
}
