import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { replay, STEP } from './public/simulation.js'

const root = fileURLToPath(new URL('./public/', import.meta.url))
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.txt': 'text/plain',
}
const assets = new Map()
for (const path of readdirSync(root, { recursive: true })) {
  if (types[extname(path)])
    assets.set('/' + path.replaceAll('\\', '/'), readFileSync(join(root, path)))
}
const template = assets.get('/index.html').toString()
assets.delete('/index.html')
const etags = new Map(
  [...assets].map(([path, bytes]) => [
    path,
    '"' + createHash('sha256').update(bytes).digest('base64url') + '"',
  ]),
)

export function gameServer(database, siteUrl = process.env.SITE_URL) {
  const origin = siteUrl && new URL(siteUrl).origin
  const db = new DatabaseSync(database)
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, best INTEGER NOT NULL DEFAULT 0, achieved INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS high_scores ON players(best DESC, achieved, id);
  `)
  const find = db.prepare('SELECT name, best FROM players WHERE id=?')
  const top = db.prepare(
    'SELECT id, name, best FROM players WHERE best > 0 ORDER BY best DESC, achieved, id LIMIT 100',
  )
  const rename = db.prepare(`INSERT INTO players VALUES (?, ?, 0, 0)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name`)
  const record = db.prepare(`INSERT INTO players VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET best=excluded.best, achieved=excluded.achieved
    WHERE excluded.best > players.best`)
  const tickets = new Map()

  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'",
    )
    function send(status, body, type = 'text/plain') {
      res.writeHead(status, {
        'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
      })
      res.end(body)
    }
    function json(data, code = 200) {
      send(code, JSON.stringify(data), 'application/json')
    }
    try {
      if (req.method === 'GET' || req.method === 'HEAD') {
        const base = origin || 'http://localhost:' + server.address().port
        if (path === '/') return send(200, template.replaceAll('{{ORIGIN}}', base), 'text/html')
        if (path === '/robots.txt')
          return send(
            200,
            'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + base + '/sitemap.xml\n',
          )
        if (path === '/sitemap.xml')
          return send(
            200,
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
              base +
              '/</loc></url></urlset>',
            'application/xml',
          )
        if (assets.has(path)) {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
          res.setHeader('ETag', etags.get(path))
          if (req.headers['if-none-match'] === etags.get(path)) return send(304)
          return send(200, assets.get(path), types[extname(path)])
        }
        if (path !== '/api/board') return send(404, 'Not found')
      } else if (req.method !== 'POST' || !path.startsWith('/api/'))
        return send(405, 'Method not allowed')

      res.setHeader('Cache-Control', 'private, no-store')
      let token = /(?:^|; *)paws=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
      if (!token) {
        if (path !== '/api/board')
          return json({ error: 'Cookies are required to save scores.' }, 401)
        token = randomBytes(24).toString('hex')
        res.setHeader(
          'Set-Cookie',
          'paws=' +
            token +
            '; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' +
            (origin?.startsWith('https:') ? '; Secure' : ''),
        )
      }
      const id = createHash('sha256').update(token).digest('hex')
      const defaultName =
        'Pilot' + parseInt(id.slice(0, 6), 16).toString().padStart(5, '0').slice(-5)
      const board = () => {
        const you = find.get(id) || { name: defaultName, best: 0 }
        return {
          you: { ...you, hasName: you.name !== defaultName },
          entries: top.all().map((row) => ({
            name: row.name,
            best: row.best,
            mine: row.id === id,
            color: parseInt(row.id[0], 16),
          })),
        }
      }
      if (req.method === 'GET' || req.method === 'HEAD') return json(board())
      if (
        req.headers['content-type'] !== 'application/json' ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return json({ error: 'Invalid request.' }, 400)
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 128000) return json({ error: 'Run too large.' }, 413)
      }
      let data
      try {
        data = JSON.parse(raw)
      } catch {
        return json({ error: 'Invalid JSON.' }, 400)
      }
      if (path === '/api/name') {
        if (typeof data?.name !== 'string' || !/^[a-zA-Z0-9_-]{2,14}$/.test(data.name))
          return json({ error: 'Use 2–14 letters, numbers, underscores or dashes.' }, 400)
        rename.run(id, data.name)
        return json(board())
      }
      if (path === '/api/run') {
        const key = randomBytes(18).toString('hex')
        const seed = randomBytes(4).readUInt32LE()
        if (tickets.size >= 10000) tickets.delete(tickets.keys().next().value)
        tickets.set(key, { id, seed, issued: Date.now() })
        return json({ key, seed })
      }
      if (path === '/api/finish') {
        const ticket = tickets.get(data?.key)
        if (!ticket || ticket.id !== id) return json({ error: 'Run unavailable.' }, 409)
        tickets.delete(data.key)
        const elapsed = Date.now() - ticket.issued
        if (elapsed > 86400000 || data.ticks * STEP > elapsed + 200)
          return json({ error: 'Run expired or invalid.' }, 400)
        const result = replay(ticket.seed, data.ticks, data.inputs)
        if (result === null) return json({ error: 'Invalid replay.' }, 400)
        if (result > 0) record.run(id, defaultName, result, Date.now())
        return json(board())
      }
      send(404, 'Not found')
    } catch (error) {
      console.error(error)
      if (!res.headersSent) json({ error: 'Unable to load scores.' }, 500)
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync('data', { recursive: true })
  const server = gameServer('data/skypaws.sqlite')
  server.listen(Number(process.env.PORT || 3000), () => {
    console.log('SkyPaws running at http://localhost:' + server.address().port)
  })
}
