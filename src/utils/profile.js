export const MAX_PROFILE_NAME = 80
export const MAX_AVATAR_LENGTH = 100_000

export function cleanProfileName(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}
