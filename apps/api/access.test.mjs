import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { getPlatformProxy } from 'wrangler'
import console from 'node:console'
import { inspect, TextEncoder } from 'node:util'
import app, { verifyProjectKey } from './dist/index.js'

test('workspace access, key lifecycle and project-scoped event ingestion', async t => {
  const proxy = await getPlatformProxy({ remoteBindings: false })
  t.after(() => proxy.dispose())
  const origin = 'http://localhost:8787'
  const env = { ...proxy.env, BETTER_AUTH_URL: origin }
  const ready = await app.request(origin + '/api/ready', {}, env)
  assert.equal(ready.status, 200)
  assert.equal(ready.headers.get('X-FlowGuard-Schema'), '0007')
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
    const draftPath = '/' + id + '/projects/' + one.id + '/rule-draft'
    const draft = { triggerEvent: 'cart.paid', expectedEvent: 'order.sent', timeoutMinutes: 7, version: 0 }
    await t.test('save and reopen a disabled workflow in its own project', async () => {
      assert.equal((await read(null, draftPath)).status, 401)
      assert.equal((await edit(other, target + '/rule-draft', draft)).status, 403)
      assert.equal((await edit(other, another + '/' + one.id + '/rule-draft', draft)).status, 404)
      assert.equal((await edit(owner, target + '/rule-draft', { ...draft, enabled: true })).status, 400)
      assert.equal((await edit(owner, target + '/rule-draft', draft)).status, 200)
      assert.equal((await edit(owner, target + '/rule-draft', draft)).status, 409)
      assert.deepEqual(await (await read(owner, draftPath)).json(), { ...draft, projectName: 'One', version: 1 })
      const saved = await env.DB.prepare('SELECT * FROM rules WHERE project_id=?').bind(one.id).first()
      assert.equal(saved.created_by, owner.id)
      assert.equal(saved.enabled, 0)
      assert.equal(saved.timeout_seconds, 420)
      assert.equal(saved.action, 'open_incident')
      assert.equal((await (await read(owner, '/' + id + '/projects/' + two.id + '/rule-draft')).json()).version, 0)
    })
    await t.test('transaction timeline isolates identical references and omits private details', async () => {
      const timeline = (project, query = 'referenceId=demo-101', user = other) =>
        read(user, '/' + id + '/projects/' + project.id + '/timeline?' + query)
      await sql(`INSERT INTO events VALUES
        (?, 'private-order', 'order.confirmed', 'demo-101', 2000, 1, '{"private":"secret"}'),
        (?, 'private-payment', 'payment.success', 'demo-101', 1000, 2, '{}'),
        (?, 'different', 'unrelated', 'demo-102', 1500, 3, '{}'),
        (?, 'private-order', 'payment.failed', 'demo-101', 3000, 4, '{}')`,
      one.id, one.id, one.id, two.id)
      const first = await timeline(one)
      assert.equal(first.status, 200)
      assert.match(first.headers.get('cache-control'), /no-store/)
      assert.deepEqual(await first.json(), { project: one, next: null, events: [
        { name: 'payment.success', occurredAt: 1000 }, { name: 'order.confirmed', occurredAt: 2000 },
      ] })
      assert.deepEqual((await (await timeline(two)).json()).events, [{ name: 'payment.failed', occurredAt: 3000 }])
      assert.equal((await timeline(three)).status, 404)
      assert.equal((await timeline(one, '')).status, 400)
      assert.equal((await timeline(one, 'referenceId=demo-101', null)).status, 401)
      await sql('DELETE FROM events WHERE project_id IN (?, ?)', one.id, two.id)
    })
    await t.test('history boundaries, scoped filters and identical timestamps', async () => {
      const path = '/' + id + '/projects/' + two.id + '/events'
      const day = Date.parse('2026-12-01')
      const date = 'from=2026-12-01&to=2026-12-01'
      const history = async query => {
        const response = await read(other, path + '?' + query)
        assert.equal(response.status, 200)
        assert.match(response.headers.get('cache-control'), /no-store/)
        return response.json()
      }
      assert.equal((await read(null, path)).status, 401)
      assert.equal((await read(owner, '/' + id + '/projects/' + three.id + '/events')).status, 404)
      assert.deepEqual((await history('')).events, [])
      for (const bad of ['cursor=bad', 'from=2026-02-30', 'from=2026-12-02&to=2026-12-01']) {
        assert.equal((await read(owner, path + '?' + bad)).status, 400)
      }
      // Seed two full pages at midnight and one event just before the next day.
      await sql(`WITH RECURSIVE seq(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM seq WHERE i<52)
        INSERT INTO events SELECT ?, printf('seed:%02d',i),
          CASE WHEN i=51 THEN 'order.confirmed' ELSE 'payment.success' END,
          CASE WHEN i<=25 THEN 'group-a' ELSE 'group-b' END,
          ? + CASE i WHEN 0 THEN -1 WHEN 51 THEN 86399999 WHEN 52 THEN 86400000 ELSE 0 END,
          ?, '{"private":"hidden"}' FROM seq`, two.id, day, day)
      const first = await history(date)
      const trace = '/' + id + '/projects/' + two.id + '/timeline?referenceId=group-a'
      const early = await (await read(other, trace)).json()
      assert.equal(early.events.length, 25)
      assert.equal(early.events[0].occurredAt, day - 1)
      const later = await (await read(other, trace + '&cursor=' + encodeURIComponent(early.next))).json()
      assert.equal(later.events.length, 1)
      assert.equal(later.next, null)
      assert.equal(first.project.id, two.id)
      assert.equal(first.events.length, 25)
      assert.deepEqual(Object.keys(first.events[0]).sort(), ['eventId', 'name', 'occurredAt', 'referenceId'])
      const next = (query, page) => history(query + '&cursor=' + encodeURIComponent(page.next))
      const middle = await next(date, first)
      const last = await next(date, middle)
      assert.equal(middle.events.length, 25)
      assert.equal(last.events.length, 1)
      assert.equal(last.next, null)
      assert.deepEqual([...first.events, ...middle.events, ...last.events].map(row => row.eventId),
        Array.from({ length: 51 }, (_, i) => 'seed:' + String(51 - i).padStart(2, '0')))
      const exact = await history(date + '&referenceId=group-a')
      assert.equal(exact.events.length, 25)
      assert.equal(exact.next, null)
      const search = date + '&name=PAYment'
      const payments = await history(search)
      const end = await next(search, payments)
      assert.equal(end.events.length, 25)
      assert.equal(end.next, null)
      assert.equal((await history(date + '&name=confirm')).events.length, 1)
      assert.equal((await history('name=%25')).events.length, 0)
      await sql('DELETE FROM events WHERE project_id=?', two.id)
    })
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
    const sendRaw = (key, body, type = 'application/json') => app.request(origin + '/api/events', {
      method: 'POST', headers: { 'Content-Type': type, ...(key && { Authorization: 'Bearer ' + key }) },
      body,
    }, env)
    const send = (key, body = sample) => sendRaw(key, JSON.stringify(body))
    assert.equal((await send(null)).status, 401)
    assert.equal((await send(firstKey, { ...sample, projectId: three.id })).status, 400)
    assert.equal((await send(firstKey, { ...sample, metadata: { nested: {} } })).status, 400)
    assert.equal((await send(firstKey, { ...sample, timestamp: 'invalid' })).status, 400)
    assert.equal((await sendRaw(firstKey, '{')).status, 400)
    assert.equal((await sendRaw(firstKey, JSON.stringify(sample), 'text/plain')).status, 415)
    for (const invalid of [
      { eventId: '' }, { name: 'a'.repeat(129) }, { referenceId: 'demo 101' },
      { timestamp: '2026-12-30T10:00:00.0001Z' }, { timestamp: '2026-12-30T10:00:00' },
      { metadata: { field: 'x'.repeat(257) } }, { metadata: { 'bad field': false } },
      { metadata: Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['k' + i, i])) },
    ]) assert.equal((await send(firstKey, { ...sample, ...invalid })).status, 400)
    const accepted = await send(firstKey)
    assert.equal(accepted.status, 201)
    assert.deepEqual(await accepted.json(), { eventId: sample.eventId })
    const retry = await send(firstKey)
    assert.equal(retry.status, 200)
    assert.deepEqual(await retry.json(), { eventId: sample.eventId, duplicate: true })
    const stored = await env.DB.prepare('SELECT * FROM events WHERE event_id = ?').bind(sample.eventId).all()
    assert.equal(stored.results.length, 1)
    const event = stored.results[0]
    assert.equal(event.project_id, one.id)
    assert.equal(event.name, sample.name)
    assert.equal(event.reference_id, sample.referenceId)
    assert.equal(event.occurred_at, Date.parse(sample.timestamp))
    assert.ok(event.received_at > 0)
    assert.deepEqual(JSON.parse(event.metadata), sample.metadata)
    assert.equal((await send(firstKey, {
      ...sample, timestamp: '2026-12-30T11:00:00+01:00', metadata: { test: true, amount: 42, source: 'demo' },
    })).status, 200)
    for (const changes of [
      { name: 'order.confirmed' }, { referenceId: 'demo-102' }, { timestamp: '2026-12-30T10:00:00.001Z' },
      { metadata: {} }, { metadata: { ...sample.metadata, amount: '42' } },
    ]) assert.equal((await send(firstKey, { ...sample, ...changes })).status, 409)
    assert.deepEqual(await env.DB.prepare('SELECT * FROM events WHERE project_id=? AND event_id=?')
      .bind(one.id, sample.eventId).first(), event)
    const fresh = () => ({ ...sample, eventId: randomUUID() })
    const concurrent = fresh()
    const responses = await Promise.all([send(firstKey, concurrent), send(firstKey, concurrent)])
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 201])
    const otherKey = (await (await changeKey(owner, 'issue', 0, projects + '/' + two.id)).json()).key
    assert.equal((await send(otherKey, { ...sample, name: 'order.confirmed' })).status, 201)
    const padded = JSON.stringify({ ...fresh(), metadata: { city: '東京' } })
    const boundary = padded + ' '.repeat(8192 - new TextEncoder().encode(padded).length)
    assert.equal((await sendRaw(firstKey, boundary + ' ')).status, 413)
    assert.equal((await sendRaw(firstKey, boundary)).status, 201)
    assert.deepEqual(await (await status()).json(), { active: true, version: 1 })
    assert.equal((await changeKey(owner, 'issue', 0)).status, 409)
    const rotated = (await (await changeKey(owner, 'rotate', 1)).json()).key
    assert.equal(await verify(firstKey), null)
    assert.equal((await send(firstKey)).status, 401)
    assert.equal((await send(rotated)).status, 200)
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
    assert.equal((await edit(other, target + '/rule-draft', { ...draft, version: 1, timeoutMinutes: 9 })).status, 200)
    assert.equal((await (await read(owner, draftPath)).json()).timeoutMinutes, 9)
    assert.equal((await changeKey(other, 'rotate', 4)).status, 403)
    assert.equal((await edit(other, target, { name: 'Renamed' })).status, 200)
    assert.equal((await listProjects(owner)).find(p => p.id === one.id).name, 'Renamed')
    assert.equal((await post(owner, target + '/archive')).status, 200)
    assert.equal((await read(owner, draftPath)).status, 404)
    assert.equal(await verify(lastKey), null)
    assert.equal((await read(owner, '/' + id + '/projects/' + one.id + '/events')).status, 404)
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
    await sql('DELETE FROM rules WHERE project_id IN (SELECT id FROM projects WHERE workspace_id=?)', id)
    await sql('DELETE FROM workspaces WHERE id IN (?, ?)', id, second ?? '')
    await sql('DELETE FROM user WHERE id IN (?, ?)', owner.id, other.id)
  }
})
