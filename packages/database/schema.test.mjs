import { URL } from 'node:url'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

function migratedDatabase() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  const directory = new URL('./migrations/', import.meta.url)
  for (const name of readdirSync(directory).filter(file => file.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL(name, directory), 'utf8'))
  }
  return db
}

test('account and workspace constraints on an empty database', () => {
  const db = migratedDatabase()
  const run = sql => db.exec(sql)
  const scalar = sql => Object.values(db.prepare(sql).get())[0]
  const reject = sql => assert.throws(() => run(sql), /constraint|owner|membership/i)
  for (const [filter, index] of [['', 'events_project_time_idx'], ["AND reference_id='demo-101'", 'events_project_reference_time_idx']]) {
    const plan = db.prepare(`EXPLAIN QUERY PLAN SELECT event_id FROM events
      WHERE project_id='p' ${filter} ORDER BY occurred_at DESC, event_id DESC LIMIT 26`).all()
    assert.ok(plan.some(row => row.detail.includes(index)))
    assert.ok(!plan.some(row => row.detail.includes('TEMP B-TREE')))
  }
  run("INSERT INTO user(id,name,email,created_at,updated_at) VALUES ('a','A','a@example.org',1,1),('b','B','b@example.org',1,1)")
  reject("UPDATE user SET email='A@example.org' WHERE id='b'")
  run("INSERT INTO session(id,token,user_id,expires_at,created_at,updated_at) VALUES ('1','synthetic','b',2,1,1)")
  reject("INSERT INTO session SELECT '2',token,user_id,expires_at,NULL,NULL,1,1 FROM session")
  run("INSERT INTO account(id,provider_id,account_id,user_id,created_at,updated_at) VALUES ('1','demo','42','b',1,1)")
  reject("INSERT INTO account(id,provider_id,account_id,user_id,created_at,updated_at) VALUES ('2','demo','42','a',1,1)")
  reject("INSERT INTO workspaces VALUES ('w','Demo','unknown',1,1)")
  run("INSERT INTO workspaces VALUES ('w','Demo','a',1,1)")
  reject("INSERT INTO projects VALUES ('p','missing','Project',1,1,NULL)")
  reject("INSERT INTO projects VALUES ('p','w',' ',1,1,NULL)")
  run("INSERT INTO projects VALUES ('p','w','Project',1,1,NULL)")
  reject("INSERT INTO events VALUES ('missing','e','payment.success','demo-101',1,2,'{}')")
  run("INSERT INTO events VALUES ('p','e','payment.success','demo-101',1,2,'{}')")
  reject("INSERT INTO events VALUES ('p','e','order.confirmed','demo-102',3,4,'{}')")
  run("INSERT INTO projects VALUES ('q','w','Second project',1,1,NULL)")
  run("INSERT INTO events VALUES ('q','e','order.confirmed','demo-102',3,4,'{}')")
  assert.equal(scalar("SELECT count(*) FROM events WHERE event_id='e'"), 2)
  reject("INSERT INTO project_keys VALUES ('p','short',1,'a',1)")
  run("INSERT INTO project_keys VALUES ('p',hex(zeroblob(32)),1,'a',1)")
  run("UPDATE project_keys SET digest=NULL,version=2")
  assert.equal(scalar('SELECT action FROM project_key_audit WHERE version=2'), 'revoke')
  assert.equal(scalar("SELECT user_id FROM memberships WHERE role='owner'"), 'a')
  reject("DELETE FROM user WHERE id='a'")
  reject('DELETE FROM memberships')
  reject("UPDATE memberships SET role='editor'")
  reject("INSERT INTO memberships VALUES ('w','b','owner',1)")
  reject("INSERT INTO memberships VALUES ('w','b','invalid',1)")
  run("INSERT INTO memberships VALUES ('w','b','viewer',1)")
  reject("INSERT INTO memberships VALUES ('w','b','editor',1)")
  run("UPDATE workspaces SET owner_id='b'")
  assert.equal(scalar("SELECT user_id FROM memberships WHERE role='owner'"), 'b')
  assert.equal(scalar("SELECT role FROM memberships WHERE user_id='a'"), 'editor')
  run('DELETE FROM workspaces')
  run('DELETE FROM user')
  for (const table of ['events', 'project_keys', 'project_key_audit', 'projects', 'memberships', 'session', 'account']) {
    assert.equal(scalar(`SELECT count(*) FROM ${table}`), 0)
  }
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  db.close()
})

test('workflow deadlines are indexed and only failed checks can have a single incident', t => {
  const db = migratedDatabase()
  t.after(() => db.close())
  db.exec(`
    INSERT INTO user(id,name,email,created_at,updated_at) VALUES ('a','A','a@example.invalid',1,1);
    INSERT INTO workspaces VALUES ('w','Demo','a',1,1);
    INSERT INTO projects VALUES ('p','w','Store',1,1,NULL), ('q','w','Other',1,1,NULL);
    INSERT INTO events VALUES
      ('p','pay','payment.success','demo-101',1000,1001,'{}'),
      ('p','later','payment.success','demo-102',2000,2001,'{}'),
      ('q','other','payment.success','demo-101',1000,1001,'{}');
  `)
  const rule = db.prepare(`INSERT INTO rules(project_id,id,version,trigger_event,expected_event,timeout_seconds,created_at)
    VALUES (?, 'checkout', ?, 'payment.success', 'order.confirmed', 300, 1)`)
  rule.run('p', 1)
  assert.throws(() => rule.run('p', 1), /UNIQUE/)
  rule.run('p', 2)
  const check = db.prepare(`INSERT INTO pending_checks
    (id,project_id,rule_id,rule_version,trigger_event_id,due_at,created_at)
    VALUES (?,?,'checkout',?,?,?,1001)`)
  assert.throws(() => check.run('bad', 'q', 1, 'other', 301000), /FOREIGN KEY/)
  assert.throws(() => check.run('bad', 'p', 1, 'other', 301000), /FOREIGN KEY/)
  rule.run('q', 1)
  check.run('a', 'p', 1, 'pay', 301000)
  check.run('b', 'p', 2, 'later', 302000)
  check.run('c', 'q', 1, 'other', 301000)
  assert.throws(() => check.run('repeat', 'p', 2, 'pay', 301000), /UNIQUE/)
  const due = "SELECT id FROM pending_checks WHERE status='pending' AND due_at<=? ORDER BY due_at,id LIMIT 10"
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + due).all(301000)
  assert.ok(plan.some(row => row.detail.includes('pending_checks_due_idx')))
  assert.ok(!plan.some(row => row.detail.includes('TEMP B-TREE')))
  assert.deepEqual(db.prepare(due).all(301000).map(row => row.id), ['a', 'c'])
  const incident = db.prepare('INSERT INTO incidents(id,project_id,check_id,opened_at) VALUES (?,?,?,301001)')
  assert.throws(() => incident.run('early', 'p', 'a'), /FOREIGN KEY/)
  db.exec("UPDATE pending_checks SET status='matched' WHERE id='c'")
  assert.throws(() => incident.run('matched', 'q', 'c'), /FOREIGN KEY/)
  db.exec("UPDATE pending_checks SET status='failed' WHERE id='a'")
  assert.throws(() => incident.run('wrong', 'q', 'a'), /FOREIGN KEY/)
  incident.run('first', 'p', 'a')
  assert.throws(() => incident.run('second', 'p', 'a'), /UNIQUE constraint failed: incidents.check_id/)
  assert.equal(db.prepare('SELECT count(*) AS n FROM incidents').get().n, 1)
  assert.throws(() => db.exec("UPDATE pending_checks SET status='matched' WHERE id='a'"), /FOREIGN KEY/)
  assert.throws(() => db.exec("DELETE FROM events WHERE event_id='pay'"), /FOREIGN KEY/)
  assert.deepEqual(db.prepare(due).all(302000).map(row => row.id), ['b'])
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
})
