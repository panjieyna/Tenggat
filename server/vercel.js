import { createClient } from '@libsql/client/web'
import { createApi, json } from './api.js'
import { createBoardStore } from './boards.js'

const MAX_VERCEL_BOARD_BYTES = 4_000_000
let api

function getApi() {
  if (api) return api
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env
  if (!url || !authToken) return null

  const client = createClient({ url: url.replace(/^libsql:/, 'https:'), authToken })
  const boards = createBoardStore(async (sql, args = []) => {
    const result = await client.execute({ sql, args })
    return result.rows
  })
  api = createApi(boards, { maxBoardBytes: MAX_VERCEL_BOARD_BYTES })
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
