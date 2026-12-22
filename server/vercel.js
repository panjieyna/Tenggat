import { createClient } from '@libsql/client/web'
import { json } from './api.js'
import { createServerRoutes } from './routes.js'

const MAX_VERCEL_BOARD_BYTES = 4_000_000
let api

function getApi() {
  if (api) return api
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env
  if (!url || !authToken) return null

  const client = createClient({ url: url.replace(/^libsql:/, 'https:'), authToken })
  const execute = async (sql, args = []) => {
    const result = await client.execute({ sql, args })
    return result.rows
  }
  api = createServerRoutes(execute, { maxBoardBytes: MAX_VERCEL_BOARD_BYTES }).handle
  return api
}

export function vercelRoute(pathname) {
  return {
    async fetch(request) {
      try {
        const handler = getApi()
        if (handler) return await handler(request, pathname)
      } catch (error) {
        console.error('Akses database Turso gagal.', error.code ?? error.name)
      }
      return json({ error: 'Server tugas tidak dapat dihubungi. Coba lagi.' }, 503)
    },
  }
}
