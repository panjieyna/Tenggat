import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { MAX_BOARD_BYTES } from './api.js'
import { createServerRoutes } from './routes.js'

const apiOnly = process.argv.includes('--api-only')
const local = apiOnly || process.argv.includes('--local')
const port = Number(apiOnly ? process.env.API_PORT ?? 3001 : process.env.PORT ?? 3000)
const hostname = local ? '127.0.0.1' : '0.0.0.0'
const dist = resolve('dist')
const dbPath = resolve(process.env.DB_PATH ?? 'data/tenggat.sqlite')
const relativeDb = relative(dist, dbPath)

if (!isAbsolute(relativeDb) && relativeDb !== '..' && !relativeDb.startsWith(`..${sep}`)) {
  throw new Error('DB_PATH harus berada di luar folder dist.')
}

const assets = new Map()
if (!apiOnly) {
  if (!await Bun.file(join(dist, 'index.html')).exists()) {
    throw new Error('Build frontend belum tersedia. Jalankan bun run build terlebih dahulu.')
  }
  for (const filename of new Bun.Glob('**/*').scanSync(dist)) {
    const pathname = `/${filename.split(/[\\/]/).map(encodeURIComponent).join('/')}`
    assets.set(pathname, Bun.file(join(dist, filename)))
  }
  assets.set('/', assets.get('/index.html'))
}

mkdirSync(dirname(dbPath), { recursive: true })
const db = new Database(dbPath)
db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
const execute = (sql, args = []) => db.query(sql).all(...args)
const { boards, handle } = createServerRoutes(execute, { secureCookies: !local })
await boards.check()

const server = Bun.serve({
  hostname,
  port,
  development: local,
  maxRequestBodySize: MAX_BOARD_BYTES,
  async fetch(request) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api' || pathname.startsWith('/api/')) return handle(request, pathname)

    const file = assets.get(pathname)
    if (file && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(request.method === 'HEAD' ? null : file, {
        headers: { 'Content-Type': file.type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' },
      })
    }
    return new Response('Halaman tidak ditemukan.', { status: 404 })
  },
  error(error) {
    console.error(error)
    return Response.json({ error: 'Layanan sementara tidak tersedia.' }, {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    })
  },
})

console.log(`Tenggat berjalan di ${server.url}`)

async function shutdown() {
  await server.stop()
  db.close()
  process.exit(0)
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
