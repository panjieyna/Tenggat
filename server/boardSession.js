import { createHash } from 'node:crypto'

export function boardCookieName(secureCookies) {
  return secureCookies ? '__Host-tenggat_board' : 'tenggat_board'
}

export function readBoardToken(request, name) {
  const prefix = `${name}=`
  const token = request.headers.get('cookie')?.split(';')
    .map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length)
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : undefined
}

export function boardId(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function isSameOrigin(request) {
  const site = request.headers.get('sec-fetch-site')
  return !site || site === 'same-origin' || site === 'none'
}
