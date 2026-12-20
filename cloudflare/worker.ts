import { replay, STEP } from '../public/simulation.js'

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const key = () => hex(crypto.getRandomValues(new Uint8Array(24)))
const day = 86400000

async function handle(req: Request, env: Bindings) {
  const db = env.DB
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
  if (!db) return reply({ error: 'Leaderboard unavailable.' }, 503)
  const url = new URL(req.url)
  const action = url.pathname.split('/').at(-1)
  const read = req.method === 'GET' && action === 'board'
  if (!read && req.method !== 'POST') return reply({ error: 'Unknown route.' }, 404)
  let token = /(?:^|; *)paws=([a-f0-9]{48})(?:;|$)/.exec(req.headers.get('cookie') || '')?.[1]
  if (!token) {
    if (!read) return reply({ error: 'Enable cookies to save scores.' }, 401)
    token = key()
    headers.set(
      'Set-Cookie',
      'paws=' +
        token +
        '; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' +
        (url.protocol === 'https:' ? '; Secure' : ''),
    )
  }
  const id = hex(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
  )
  const defaultName = 'Pilot' + parseInt(id.slice(0, 6), 16).toString().padStart(5, '0').slice(-5)
  const board = async () => {
    const [own, top] = await db.batch([
      db.prepare('SELECT name,best FROM players WHERE id=?').bind(id),
      db.prepare(
        'SELECT id,name,best FROM players WHERE best > 0 ORDER BY best DESC,achieved,id LIMIT 100',
      ),
    ])
    const you = own.results[0] || { name: defaultName, best: 0 }
    return reply({
      you: { ...you, hasName: you.name !== defaultName },
      entries: top.results.map((row) => ({
        name: row.name,
        best: row.best,
        mine: row.id === id,
        color: parseInt(String(row.id)[0], 16),
      })),
    })
  }
  if (read) return board()
  if (
    req.headers.get('content-type') !== 'application/json' ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    return reply({ error: 'Invalid request.' }, 400)
  if (Number(req.headers.get('content-length')) > 128000)
    return reply({ error: 'Run too large.' }, 413)
  const raw = await req.text()
  if (raw.length > 128000) return reply({ error: 'Run too large.' }, 413)
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return reply({ error: 'Invalid JSON.' }, 400)
  }
  if (action === 'name') {
    if (typeof data?.name !== 'string' || !/^[a-zA-Z0-9_-]{2,14}$/.test(data.name))
      return reply({ error: 'Use 2–14 letters, numbers, underscores or dashes.' }, 400)
    await db
      .prepare(
        'INSERT INTO players (id,name) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',
      )
      .bind(id, data.name)
      .run()
    return board()
  }
  if (action === 'run') {
    const ticket = key()
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    await db.batch([
      db.prepare('DELETE FROM tickets WHERE issued < ?').bind(Date.now() - day),
      db
        .prepare('INSERT INTO tickets (key,player,seed,issued) VALUES (?,?,?,?)')
        .bind(ticket, id, seed, Date.now()),
    ])
    return reply({ key: ticket, seed })
  }
  if (action === 'finish' && typeof data?.key === 'string') {
    const ticket = await db
      .prepare('DELETE FROM tickets WHERE key=? AND player=? RETURNING seed,issued')
      .bind(data.key, id)
      .first<{ seed: number; issued: number }>()
    if (!ticket) return reply({ error: 'Run unavailable.' }, 409)
    const elapsed = Date.now() - ticket.issued
    if (elapsed > day || data.ticks * STEP > elapsed + 200)
      return reply({ error: 'Run expired or invalid.' }, 400)
    const result = replay(ticket.seed, data.ticks, data.inputs)
    if (result === null) return reply({ error: 'Invalid replay.' }, 400)
    if (result > 0)
      await db
        .prepare(
          'INSERT INTO players (id,name,best,achieved) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET best=excluded.best, achieved=excluded.achieved WHERE excluded.best>players.best',
        )
        .bind(id, defaultName, result, Date.now())
        .run()
    return board()
  }
  return reply({ error: 'Unknown route.' }, 404)
}

type Bindings = { DB: D1Database; ASSETS: Fetcher }

export default {
  async fetch(request: Request, env: Bindings) {
    const { pathname, origin } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handle(request, env)
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405 })
    if (pathname === '/robots.txt') {
      return new Response(
        'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + origin + '/sitemap.xml\n',
      )
    }
    if (pathname === '/sitemap.xml') {
      return new Response(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
          origin +
          '/</loc></url></urlset>',
        { headers: { 'content-type': 'application/xml' } },
      )
    }
    if (pathname !== '/') return env.ASSETS.fetch(request)
    const index = await env.ASSETS.fetch(origin + '/')
    if (!index.ok) return index
    return new Response((await index.text()).replaceAll('{{ORIGIN}}', origin), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'referrer-policy': 'same-origin',
        'x-content-type-options': 'nosniff',
        'content-security-policy':
          "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'",
      },
    })
  },
}
