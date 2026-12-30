import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { env, execPath } from 'node:process'

if (env.WORKERS_CI === '1' && env.WORKERS_CI_BRANCH === 'main') {
  const cli = 'node_modules/wrangler/bin/wrangler.js'
  const keys = JSON.parse(execFileSync(execPath, [cli, 'secret', 'list', '--format', 'json'], { encoding: 'utf8' }))
  if (!keys.some(key => key.name === 'BETTER_AUTH_SECRET')) {
    execFileSync(execPath, [cli, 'secret', 'put', 'BETTER_AUTH_SECRET'], {
      input: randomBytes(48).toString('base64url'),
      stdio: ['pipe', 'inherit', 'inherit'],
    })
  }
}
