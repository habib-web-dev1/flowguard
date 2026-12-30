import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import test from 'node:test'

test('tester registration, duplicate, wrong password, session revocation', async () => {
  const { LOCAL_TESTER_CODE } = parseEnv(readFileSync('.dev.vars', 'utf8'))
  const origin = 'http://localhost:8787'
  const user = { name: 'Test', email: randomUUID() + '@example.invalid', password: randomUUID() }
  let cookie = ''
  async function request(path, body, code = '') {
    const res = await globalThis.fetch(origin + '/api/auth/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin, cookie, 'Content-Type': 'application/json', 'X-Demo-Code': code },
      body: JSON.stringify(body),
    })
    if (res.ok && res.headers.has('set-cookie') && path !== 'sign-out') {
      cookie = res.headers.getSetCookie().map(s => s.split(';')[0]).join('; ')
    }
    return res
  }
  const signup = 'sign-up/email'
  assert.equal((await request(signup, user)).status, 403)
  assert.equal((await request(signup, user, LOCAL_TESTER_CODE)).status, 200)
  const session = async () => (await request('get-session')).json()
  assert.equal((await session()).user.email, user.email)
  assert.equal((await request('sign-out', {})).status, 200)
  assert.equal(await session(), null)
  cookie = ''
  assert.equal((await request(signup, user, LOCAL_TESTER_CODE)).status, 422)
  assert.equal((await request('sign-in/email', { ...user, password: randomUUID() })).status, 401)
  assert.equal(await session(), null)
  assert.equal((await request('sign-in/email', user)).status, 200)
  assert.equal((await session()).user.email, user.email)
  assert.equal((await request('sign-out', {})).status, 200)
  assert.equal(await session(), null)
})
