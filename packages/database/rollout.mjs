import console from 'node:console'
import { execFileSync } from 'node:child_process'
import { env, execPath } from 'node:process'

// One-time rollout from the authenticated production build only.
if (env.WORKERS_CI && env.WORKERS_CI_BRANCH === 'main') {
  const run = (...args) => execFileSync(execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', ...args], { stdio: 'inherit' })
  run('time-travel', 'info', 'DB')
  run('migrations', 'apply', 'DB', '--remote')
  run('execute', 'DB', '--remote', '--command',
    'SELECT r.id, c.due_at, i.check_id FROM pending_checks c INDEXED BY pending_checks_due_idx JOIN rules r ON r.project_id=c.project_id AND r.id=c.rule_id AND r.version=c.rule_version LEFT JOIN incidents i ON i.check_id=c.id WHERE c.status=\'pending\' LIMIT 0')
  console.log('Verified Day 22 workflow schema')
}
