export const REMINDER_OFFSETS = [180, 120, 60, 30, 20, 10, 5]

export function formatReminderLead(minutes) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (!hours) return `${remainder} menit`
  return remainder ? `${hours} jam ${remainder} menit` : `${hours} jam`
}
