import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { URL } from 'node:url'
import test from 'node:test'
import { getPlatformProxy } from 'wrangler'
import app, { isInvitedGoogleUser } from './dist/index.js'

test('Google redirect, cancellation, tester linking and session expiry', async t => {
  const proxy = await getPlatformProxy({ remoteBindings: false })
  t.after(() => proxy.dispose())
  const origin = 'http://localhost:8787'
  const env = { ...proxy.env, BETTER_AUTH_URL: origin, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' }
  let cookie = ''
  function call(path, body) {
    return app.request(origin + '/api/auth/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, origin, 'Content-Type': 'application/json', 'X-Demo-Code': env.LOCAL_TESTER_CODE },
      body: JSON.stringify(body),
    }, env)
  }
  function cookies(response) {
    return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
  }
  assert.deepEqual(await (await call('providers')).json(), { google: false, googleInvites: false })
  assert.equal((await call('sign-in/social', {})).status, 404)
  env.GOOGLE_CLIENT_ID = 'sample.apps.googleusercontent.com'
  env.GOOGLE_CLIENT_SECRET = randomUUID()
  assert.deepEqual(await (await call('providers')).json(), { google: true, googleInvites: false })
  env.GOOGLE_TESTER_EMAIL = 'tester@example.com'
  assert.deepEqual(await (await call('providers')).json(), { google: true, googleInvites: true })
  assert.equal((await call('link-social', {})).status, 401)
  const start = await call('sign-in/social', {})
  assert.equal(start.status, 200)
  cookie = cookies(start)
  const url = new URL((await start.json()).url)
  assert.equal(url.origin, 'https://accounts.google.com')
  assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/auth/callback/google')
  const state = url.searchParams.get('state')
  assert.ok(state)
  const cancel = await call('callback/google?error=access_denied&state=' + state)
  const target = new URL(cancel.headers.get('location'), origin)
  assert.equal(target.pathname, '/account')
  assert.equal(target.searchParams.get('error'), 'access_denied')
  assert.equal(await (await call('get-session')).json(), null)
  cookie = ''
  const user = { name: 'Demo', email: randomUUID() + '@example.invalid', password: randomUUID() }
  const signup = await call('sign-up/email', user)
  assert.equal(signup.status, 200)
  cookie = cookies(signup)
  const { session } = await (await call('get-session')).json()
  assert.equal((await call('link-social', {})).status, 200)
  await env.DB.prepare('UPDATE session SET expires_at = 1 WHERE id = ?').bind(session.id).run()
  assert.equal(await (await call('get-session')).json(), null)
  assert.equal((await call('link-social', {})).status, 401)
})

test('only an explicitly invited verified Google email may register', () => {
  const address = 'tester@example.invalid'
  assert.equal(isInvitedGoogleUser(address, true), false)
  assert.equal(isInvitedGoogleUser(address, true, ' '), false)
  assert.equal(isInvitedGoogleUser(address, false, address), false)
  assert.equal(isInvitedGoogleUser(address, true, 'other@example.invalid'), false)
  assert.equal(isInvitedGoogleUser(address, true, address.toUpperCase()), true)
})
