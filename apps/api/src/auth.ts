import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { connectDatabase, type DatabaseBindings } from '@flowguard/database'

export type Bindings = DatabaseBindings & {
  BETTER_AUTH_URL: string
  BETTER_AUTH_SECRET: string
  DEMO_CODE_HASH?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
}

export async function validCode(code: string, expected?: string) {
  if (!expected || !code || code.length > 128) return false
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') === expected
}

export function googleCredentials(env: Bindings) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim()
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

export function createAuth(env: Bindings) {
  const google = googleCredentials(env)
  return betterAuth({
    appName: 'FlowGuard',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(connectDatabase(env.DB), { provider: 'sqlite' }),
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
    socialProviders: google ? { google: { ...google, disableSignUp: true } } : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: true, disableImplicitLinking: true, allowDifferentEmails: false },
    },
    logger: { disabled: true },
  })
}
