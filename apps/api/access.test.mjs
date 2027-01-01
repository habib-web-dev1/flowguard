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
  const second = randomUUID()
  const edit = (account, route, body, source = origin) => app.request(origin + '/api/' + route, {
    method: 'PATCH', headers: { cookie: account?.cookie ?? '', origin: source, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, env)
  const profile = async account => (await (await app.request(origin + '/api/auth/get-session',
    { headers: { cookie: account.cookie } }, env)).json()).user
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
    const list = '?list=1'
    assert.equal((await read(null, list)).status, 401)
    assert.deepEqual(await (await read(other, list)).json(), [])
    await sql('INSERT INTO workspaces VALUES (?, ?, ?, 1, 1)', second, 'Other', other.id)
    assert.equal((await read(owner, '/' + second)).status, 404)
    await sql("INSERT INTO memberships VALUES (?, ?, 'viewer', 1)", id, other.id)
    const choices = await (await read(other, list)).json()
    assert.deepEqual(choices.map(w => w.id), [id, second].sort())
    assert.equal((await (await read(other)).json()).role, 'viewer')
    const route = 'workspaces/' + id
    const change = { name: '  Updated  ' }
    for (const target of ['profile', route]) {
      assert.equal((await edit(null, target, change)).status, 401)
      assert.equal((await edit(owner, target, change, 'https://example.invalid')).status, 403)
      for (const bad of [{ name: ' ' }, { name: 'a'.repeat(81) }, { ...change, userId: other.id }]) {
        assert.equal((await edit(owner, target, bad)).status, 400)
      }
      assert.equal((await edit(owner, target, change)).status, 200)
    }
    assert.equal((await profile(owner)).name, 'Updated')
    assert.equal((await profile(other)).name, 'Test')
    const deniedEdit = () => edit(other, route, { name: 'Not allowed' })
    assert.equal((await deniedEdit()).status, 403)
    await sql("UPDATE memberships SET role = 'editor' WHERE user_id = ? AND workspace_id = ?", other.id, id)
    assert.equal((await deniedEdit()).status, 403)
    await sql('DELETE FROM memberships WHERE user_id = ? AND workspace_id = ?', other.id, id)
    assert.deepEqual(await (await read(other, list)).json(), [{ id: second, name: 'Other', role: 'owner' }])
    assert.equal((await read(other)).status, 404)
    assert.equal((await deniedEdit()).status, 404)
    assert.equal((await (await read(owner)).json()).name, 'Updated')
    await sql('UPDATE session SET expires_at = 1 WHERE user_id = ?', owner.id)
    assert.equal((await read(owner)).status, 401)
    assert.equal((await edit(owner, route, change)).status, 401)
  } finally {
    await sql('DELETE FROM workspaces WHERE id IN (?, ?)', id, second)
    await sql('DELETE FROM user WHERE id IN (?, ?)', owner.id, other.id)
  }
})
