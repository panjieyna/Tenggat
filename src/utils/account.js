async function authRequest(action, payload = {}) {
  const response = await fetch(action ? `/api/auth?action=${action}` : '/api/auth', {
    method: action ? 'POST' : 'GET',
    headers: action ? { 'Content-Type': 'application/json' } : undefined,
    body: action ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout?.(6000),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error ?? 'Layanan akun tidak dapat dihubungi. Coba lagi.')
  return result
}

export const readAccount = () => authRequest()
export const mergeGuestTasks = () => authRequest('merge-guest')
export const logout = () => authRequest('logout')
export const updateProfile = (changes) => authRequest('profile', changes)

export const IDENTITY_CHANGE_KEY = 'tenggat:identity-change'

export function notifyIdentityChange() {
  try { window.localStorage.setItem(IDENTITY_CHANGE_KEY, String(Date.now())) } catch { /* Penyimpanan lokal dapat diblokir. */ }
}
