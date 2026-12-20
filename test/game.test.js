import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { gameServer } from '../server.js'
import { createRun, replay, step, STEP } from '../public/simulation.js'

function flight(seed, wanted) {
  const run = createRun(seed)
  const inputs = []
  while (!run.ended) {
    const goal = run.gates.find((g) => g.x + 32 > 75)?.center ?? 105
    const flap = !run.tick || (run.score < wanted && run.y >= goal + 10 && run.v > 0)
    if (flap) inputs.push(run.tick)
    step(run, flap)
  }
  assert.equal(run.score, wanted)
  return { ticks: run.tick, inputs }
}

test('gates stay passable as speed rises, replay rejects incomplete or malformed runs', () => {
  for (const seed of [1, 32, 123456, 4294967295]) {
    const { ticks, inputs } = flight(seed, 125)
    assert.equal(replay(seed, ticks, inputs), 125)
    assert.equal(replay(seed, ticks - 1, inputs), null)
    assert.equal(replay(seed, ticks, [...inputs, 0]), null)
    assert.equal(replay(seed, ticks, []), null)
    assert.equal(replay(seed, Infinity, inputs), null)
  }
})

test('scores are verified, shared, persistent and limited to the 100 best players', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'skypaws-'))
  const dbPath = join(dir, 'test.sqlite')
  let server, url
  async function boot() {
    server = gameServer(dbPath, 'https://sky.example')
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = 'http://127.0.0.1:' + server.address().port
  }
  async function close() {
    await new Promise((resolve) => server.close(resolve))
  }
  t.after(async () => {
    if (server.listening) await close()
    rmSync(dir, { recursive: true, force: true })
  })
  await boot()
  const html = await (await fetch(url)).text()
  assert.match(html, /rel="canonical" href="https:\/\/sky.example\/"/)
  assert.match(await (await fetch(url + '/sitemap.xml')).text(), /https:\/\/sky.example\//)
  assert.equal((await fetch(url + '/data/skypaws.sqlite')).status, 404)
  async function cookie() {
    return (await fetch(url + '/api/board')).headers.get('set-cookie').split(';')[0]
  }
  const me = await cookie(),
    stranger = await cookie()
  async function api(client, route, data, expected = 200) {
    const res = await fetch(url + '/api/' + route, {
      method: data ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', cookie: client },
      body: JSON.stringify(data),
    })
    assert.equal(res.status, expected)
    return res.json()
  }
  await api(me, 'name', { name: '<script>' }, 400)
  await api(me, 'name', { name: 'Paws_1' })
  t.mock.method(Date, 'now', () => now)
  let now = 1000000
  async function score(wanted) {
    const { key, seed } = await api(me, 'run', {})
    const data = { key, ...flight(seed, wanted), score: 99999 }
    await api(stranger, 'finish', data, 409)
    now += Math.ceil(data.ticks * STEP)
    const board = await api(me, 'finish', data)
    await api(me, 'finish', data, 409)
    return board
  }
  const early = await api(me, 'run', {})
  await api(me, 'finish', { ...early, ...flight(early.seed, 2) }, 400)
  assert.equal((await score(8)).you.best, 8)
  assert.equal((await score(2)).you.best, 8)
  assert.equal((await score(12)).you.best, 12)
  assert.equal((await score(0)).entries.length, 1)
  await api(me, 'name', { name: 'Pixel' })
  await close()
  await boot()
  const shared = await api(stranger, 'board')
  assert.equal(shared.entries[0].name, 'Pixel')
  assert.equal(shared.entries[0].mine, false)
  assert.equal(shared.entries[0].best, 12)
  assert.equal(shared.you.best, 0)
  const db = new DatabaseSync(dbPath)
  const add = db.prepare('INSERT INTO players VALUES(?, ?, ?, ?)')
  for (let i = 1; i <= 105; i++) add.run(i.toString(16), 'Tester' + i, i, now + i)
  db.close()
  const top = (await api(me, 'board')).entries
  assert.equal(top.length, 100)
  assert.equal(top[0].best, 105)
  assert.equal(top.at(-1).best, 7)
  assert.equal(top.filter((e) => e.mine).length, 1)
  assert.equal(top.find((e) => e.best === 12).name, 'Pixel')
})
