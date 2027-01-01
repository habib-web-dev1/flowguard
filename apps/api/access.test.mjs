import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { getPlatformProxy } from 'wrangler'
import app from './dist/index.js'

test('private workspace reads require a live session and current membership', async t => {
  const proxy = await getPlatformProxy({ remoteBindings: false })
  t.after(() => proxy.dispose())
  const origin = 'http://localhost:8787'
  const env = { ...proxy.env, BETTER_AUTH_URL: origin }
  const sql = (query, ...args) => env.DB.prepare(query).bind(...args).run()
  async function register() {
    const response = await app.request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json', 'X-Demo-Code': env.LOCAL_TESTER_CODE },
      body: JSON.stringify({ name: 'Test', email: randomUUID() + '@example.invalid', password: randomUUID() }),
    }, env)
    assert.equal(response.status, 200)
    const { user } = await response.json()
    return { id: user.id, cookie: response.headers.getSetCookie().map(v => v.split(';')[0]).join('; ') }
  }
  const owner = await register()
  const other = await register()
  const id = randomUUID()
  const read = (account, path = '/' + id) => app.request(origin + '/api/workspaces' + path,
    { headers: { cookie: account?.cookie ?? '' } }, env)
  try {
    await sql('INSERT INTO workspaces VALUES (?, ?, ?, 1, 1)', id, 'Private', owner.id)
    for (const path of ['', '/' + id]) {
      assert.equal((await read(null, path)).status, 401)
      const allowed = await read(owner, path)
      assert.equal(allowed.status, 200)
      assert.match(allowed.headers.get('cache-control'), /no-store/)
      assert.deepEqual(await allowed.json(), { id, name: 'Private', role: 'owner' })
      const denied = await read(other, path)
      assert.equal(denied.status, 404)
      assert.deepEqual(await denied.json(), { message: 'Workspace unavailable' })
    }
    await sql("INSERT INTO memberships VALUES (?, ?, 'viewer', 1)", id, other.id)
    assert.equal((await (await read(other)).json()).role, 'viewer')
    await sql('DELETE FROM memberships WHERE user_id = ?', other.id)
    assert.equal((await read(other)).status, 404)
    await sql('UPDATE session SET expires_at = 1 WHERE user_id = ?', owner.id)
    assert.equal((await read(owner)).status, 401)
  } finally {
    await sql('DELETE FROM workspaces WHERE id = ?', id)
    await sql('DELETE FROM user WHERE id IN (?, ?)', owner.id, other.id)
  }
})
