import assert from 'node:assert/strict'
import { createRun, step, STEP } from '../public/simulation.js'
const base = 'http://127.0.0.1:8797'
const html = await (await fetch(base)).text()
assert.ok(html.includes('Add name') && html.includes(base + '/'))
for (const path of [
  '/style.css',
  '/app.js',
  '/simulation.js',
  '/art/cat.png',
  '/fonts/press.woff2',
  '/sitemap.xml',
])
  assert.equal((await fetch(base + path)).status, 200)
const start = await fetch(base + '/api/board')
assert.equal(start.status, 200)
const cookie = start.headers.get('set-cookie').split(';')[0]
async function post(route, body, code = 200) {
  const response = await fetch(base + '/api/' + route, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.text()
  assert.equal(response.status, code, data.slice(0, 90))
  return JSON.parse(data)
}
const name = 'Test' + Date.now().toString().slice(-8)
assert.equal((await post('name', { name })).you.name, name)
const { key, seed } = await post('run', {})
const run = createRun(seed),
  inputs = []
while (!run.ended) {
  const target = run.gates.find((g) => g.x + 32 > 75)?.center ?? 105
  const tap = run.tick === 0 || (run.score < 1 && run.y > target + 10 && run.v > 0)
  if (tap) inputs.push(run.tick)
  step(run, tap)
}
await new Promise((done) => setTimeout(done, run.tick * STEP + 100))
const payload = { key, ticks: run.tick, inputs }
const result = await post('finish', payload)
assert.equal(result.you.best, 1)
assert.ok(result.entries.some((row) => row.mine && row.name === name))
await post('finish', payload, 409)
const other = await (await fetch(base + '/api/board')).json()
assert.ok(other.entries.some((row) => !row.mine && row.name === name && row.best === 1))
console.log(
  'Hosted build passed assets, nicknames, replays, repeated submission and shared scoreboard checks.',
)
