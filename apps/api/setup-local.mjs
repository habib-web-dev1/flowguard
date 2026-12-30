import { randomBytes, createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const secret = () => randomBytes(32).toString('base64url')
const demoCode = secret()
const digest = createHash('sha256').update(demoCode).digest('hex')
writeFileSync('.dev.vars', [
  'BETTER_AUTH_URL=http://localhost:8787',
  'BETTER_AUTH_SECRET=' + secret(),
  'DEMO_CODE_HASH=' + digest,
  'LOCAL_TESTER_CODE=' + demoCode,
  '',
].join('\n'), { flag: 'wx', mode: 0o600 })
