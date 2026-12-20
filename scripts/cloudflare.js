import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const [mode] = process.argv.slice(2)
if (!['deploy', 'preview', 'check'].includes(mode))
  throw new Error('Choose deploy, preview or check.')
const remote = mode === 'deploy'
const file = remote ? 'wrangler.json' : 'wrangler.local.json'
const config = {
  name: 'skypaws',
  main: 'cloudflare/worker.ts',
  compatibility_date: '2026-12-01',
  workers_dev: true,
  assets: { directory: './public', binding: 'ASSETS', run_worker_first: ['/'] },
}
function wrangler(...args) {
  const child = spawnSync(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', ...args, '--config', file],
    {
      stdio: 'inherit',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    },
  )
  if (child.error) throw child.error
  if (child.status !== 0) process.exit(child.status ?? 1)
}

if (!remote) {
  config.d1_databases = [
    {
      binding: 'DB',
      database_name: 'skypaws-local',
      database_id: '00000000-0000-4000-8000-000000000000',
    },
  ]
  writeFileSync(file, JSON.stringify(config, null, 2))
  wrangler('d1', 'migrations', 'apply', 'DB', '--local')
  if (mode === 'preview') wrangler('dev', '--local', '--ip', '127.0.0.1', '--port', '8797')
  else wrangler('deploy', '--dry-run')
} else {
  // Keep the account-specific ID between deploys. Local checks never touch this file.
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(config, null, 2))
  const read = () => JSON.parse(readFileSync(file, 'utf8'))
  const binding = () => read().d1_databases?.find((db) => db.binding === 'DB')
  if (!binding()) {
    wrangler('d1', 'create', read().name + '-scores', '--binding', 'DB', '--update-config')
  }
  if (!binding()?.database_id)
    throw new Error('Check the DB binding in wrangler.json before deploying.')
  wrangler('d1', 'migrations', 'apply', 'DB', '--remote')
  wrangler('deploy')
}
