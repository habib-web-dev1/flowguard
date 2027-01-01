import console from 'node:console'
import { execFileSync } from 'node:child_process'
import { env, execPath } from 'node:process'

// One-time rollout from the authenticated production build only.
if (env.WORKERS_CI && env.WORKERS_CI_BRANCH === 'main') {
  const run = (...args) => execFileSync(execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', ...args], { stdio: 'inherit' })
  run('time-travel', 'info', 'DB')
  run('migrations', 'apply', 'DB', '--remote')
  run('execute', 'DB', '--remote', '--command',
    'SELECT k.version, a.action FROM project_keys k JOIN project_key_audit a ON k.project_id = a.project_id LIMIT 0')
  console.log('Verified Day 16 key schema')
}
