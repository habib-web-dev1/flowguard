import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { getPlatformProxy } from 'wrangler'
import console from 'node:console'
import { inspect } from 'node:util'
import app, { verifyProjectKey } from './dist/index.js'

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
  let second
  const post = (account, route, name) => app.request(origin + '/api/' + route, {
    method: 'POST', headers: { cookie: account?.cookie ?? '', origin, 'Content-Type': 'application/json' },
    body: name === undefined ? undefined : JSON.stringify({ name }),
  }, env)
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
    const first = await post(other, 'first-workspace')
    assert.equal(first.status, 201)
    second = (await first.json()).id
    assert.equal((await post(other, 'first-workspace')).status, 409)
    const projects = 'workspaces/' + id + '/projects'
    const listProjects = async (user, workspace = id) =>
      (await (await read(user, '/' + workspace + '/projects')).json()).projects
    assert.equal((await post(null, projects, 'Denied')).status, 401)
    assert.equal((await post(other, projects, 'Denied')).status, 404)
    assert.equal((await post(owner, projects, ' ')).status, 400)
    const created = await post(owner, projects, 'One')
    assert.equal(created.status, 201)
    const one = await created.json()
    const two = await (await post(owner, projects, 'Two')).json()
    const another = 'workspaces/' + second + '/projects'
    const three = await (await post(other, another, 'Three')).json()
    assert.equal((await edit(other, another + '/' + one.id, { name: 'Cross' })).status, 404)
    assert.equal((await post(other, another + '/' + one.id + '/archive')).status, 404)
    assert.equal((await read(owner, '/' + second)).status, 404)
    await sql("INSERT INTO memberships VALUES (?, ?, 'viewer', 1)", id, other.id)
    const choices = await (await read(other, list)).json()
    assert.deepEqual(choices.map(w => w.id), [id, second].sort())
    assert.equal((await (await read(other)).json()).role, 'viewer')
    const target = projects + '/' + one.id
    const logs = []
    for (const method of ['debug', 'info', 'log', 'warn', 'error']) {
      t.mock.method(console, method, (...args) => logs.push(inspect(args)))
    }
    const changeKey = (user, action, version, project = target, source = origin) =>
      app.request(origin + '/api/' + project + '/key', {
        method: 'POST', headers: { cookie: user?.cookie ?? '', origin: source, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, version }),
      }, env)
    const status = () => read(owner, '/' + id + '/projects/' + one.id + '/key')
    assert.equal((await changeKey(null, 'issue', 0)).status, 401)
    assert.equal((await changeKey(other, 'issue', 0)).status, 403)
    assert.equal((await changeKey(other, 'issue', 0, another + '/' + one.id)).status, 409)
    assert.equal((await changeKey(owner, 'issue', 0, target, 'https://example.invalid')).status, 403)
    assert.deepEqual(await (await status()).json(), { active: false, version: 0 })
    const issue = await changeKey(owner, 'issue', 0)
    assert.equal(issue.status, 200)
    assert.match(issue.headers.get('cache-control'), /no-store/)
    const firstKey = (await issue.json()).key
    const verify = key => verifyProjectKey(env.DB, key)
    const scope = { projectId: one.id, workspaceId: id }
    assert.deepEqual(await verify(firstKey), scope)
    const sample = {
      eventId: 'pay-' + randomUUID(), name: 'payment.success', referenceId: 'demo-101',
      timestamp: '2026-12-30T10:00:00Z', metadata: { source: 'demo', amount: 42, test: true },
    }
    const send = (key, body = sample) => app.request(origin + '/api/events', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: JSON.stringify(body),
    }, env)
    assert.equal((await send(null)).status, 401)
    assert.equal((await send(firstKey, { ...sample, projectId: three.id })).status, 400)
    assert.equal((await send(firstKey, { ...sample, metadata: { nested: {} } })).status, 400)
    assert.equal((await send(firstKey, { ...sample, timestamp: 'invalid' })).status, 400)
    const accepted = await send(firstKey)
    assert.equal(accepted.status, 201)
    assert.deepEqual(await accepted.json(), { eventId: sample.eventId })
    const stored = await env.DB.prepare('SELECT * FROM events WHERE event_id = ?').bind(sample.eventId).all()
    assert.equal(stored.results.length, 1)
    const event = stored.results[0]
    assert.equal(event.project_id, one.id)
    assert.equal(event.name, sample.name)
    assert.equal(event.reference_id, sample.referenceId)
    assert.equal(event.occurred_at, Date.parse(sample.timestamp))
    assert.ok(event.received_at > 0)
    assert.deepEqual(JSON.parse(event.metadata), sample.metadata)
    const fresh = () => ({ ...sample, eventId: randomUUID() })
    assert.deepEqual(await (await status()).json(), { active: true, version: 1 })
    assert.equal((await changeKey(owner, 'issue', 0)).status, 409)
    const rotated = (await (await changeKey(owner, 'rotate', 1)).json()).key
    assert.equal(await verify(firstKey), null)
    assert.equal((await send(firstKey, fresh())).status, 401)
    assert.equal((await changeKey(owner, 'revoke', 1)).status, 409)
    assert.deepEqual(await verify(rotated), scope)
    const record = await env.DB.prepare('SELECT * FROM project_keys WHERE project_id=?').bind(one.id).first()
    assert.equal(record.digest.length, 64)
    const revoked = await changeKey(owner, 'revoke', 2)
    assert.deepEqual(await revoked.json(), { active: false, version: 3 })
    assert.equal(await verify(rotated), null)
    assert.equal((await send(rotated, fresh())).status, 401)
    const lastKey = (await (await changeKey(owner, 'issue', 3)).json()).key
    assert.deepEqual(await verify(lastKey), scope)
    const audit = (await env.DB.prepare('SELECT * FROM project_key_audit WHERE project_id=? ORDER BY version').bind(one.id).all()).results
    assert.deepEqual(audit.map(row => row.action), ['issue', 'rotate', 'revoke', 'issue'])
    assert.ok(audit.every(row => row.actor_id === owner.id))
    assert.ok(!JSON.stringify([logs, audit, record]).includes('fg_live_'))
    assert.ok(!JSON.stringify([logs, audit]).includes(record.digest))
    assert.equal((await listProjects(other)).length, 2)
    assert.equal((await post(other, projects, 'Denied')).status, 403)
    assert.equal((await edit(other, target, { name: 'Denied' })).status, 403)
    assert.equal((await post(other, target + '/archive')).status, 403)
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
    assert.equal((await changeKey(other, 'rotate', 4)).status, 403)
    assert.equal((await edit(other, target, { name: 'Renamed' })).status, 200)
    assert.equal((await listProjects(owner)).find(p => p.id === one.id).name, 'Renamed')
    assert.equal((await post(owner, target + '/archive')).status, 200)
    assert.equal(await verify(lastKey), null)
    assert.equal((await send(lastKey, fresh())).status, 401)
    assert.equal((await changeKey(owner, 'rotate', 4)).status, 409)
    assert.equal((await edit(owner, target, { name: 'Archived' })).status, 404)
    assert.deepEqual(await listProjects(owner), [two])
    assert.deepEqual(await listProjects(other, second), [three])
    assert.ok(await env.DB.prepare('SELECT archived_at FROM projects WHERE id=?').bind(one.id).first('archived_at'))
    assert.equal((await deniedEdit()).status, 403)
    await sql('DELETE FROM memberships WHERE user_id = ? AND workspace_id = ?', other.id, id)
    assert.deepEqual(await (await read(other, list)).json(), [{ id: second, name: 'My workspace', role: 'owner' }])
    assert.equal((await read(other)).status, 404)
    assert.equal((await deniedEdit()).status, 404)
    assert.equal((await (await read(owner)).json()).name, 'Updated')
    await sql('UPDATE session SET expires_at = 1 WHERE user_id = ?', owner.id)
    assert.equal((await read(owner)).status, 401)
    assert.equal((await edit(owner, route, change)).status, 401)
  } finally {
    await sql('DELETE FROM workspaces WHERE id IN (?, ?)', id, second ?? '')
    await sql('DELETE FROM user WHERE id IN (?, ?)', owner.id, other.id)
  }
})
