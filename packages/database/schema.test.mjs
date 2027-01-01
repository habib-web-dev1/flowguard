import { URL } from 'node:url'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

test('account and workspace constraints on an empty database', () => {
  const db = new DatabaseSync(':memory:')
  const run = sql => db.exec(sql)
  const scalar = sql => Object.values(db.prepare(sql).get())[0]
  const reject = sql => assert.throws(() => run(sql), /constraint|owner|membership/i)
  run('PRAGMA foreign_keys = ON')
  run(readFileSync(new URL('./migrations/0001_accounts_workspaces.sql', import.meta.url), 'utf8'))
  run(readFileSync(new URL('./migrations/0002_projects.sql', import.meta.url), 'utf8'))
  run(readFileSync(new URL('./migrations/0003_project_keys.sql', import.meta.url), 'utf8'))
  run(readFileSync(new URL('./migrations/0004_events.sql', import.meta.url), 'utf8'))
  run(readFileSync(new URL('./migrations/0005_event_history.sql', import.meta.url), 'utf8'))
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
