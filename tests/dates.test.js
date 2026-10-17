import { describe, expect, it } from 'vitest'
import { daysUntil, deadlineTone, describeDeadline, parseISODate, toISODate } from '../src/utils/dates.js'

const today = new Date(2026, 9, 17, 15, 30) // 17 Okt 2026, sore hari

describe('dates', () => {
  it('toISODate memakai tanggal lokal dengan nol di depan', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  it('parseISODate menolak format dan tanggal yang tidak ada', () => {
    expect(parseISODate('2026-02-30')).toBeNull()
    expect(parseISODate('17-10-2026')).toBeNull()
    expect(parseISODate(null)).toBeNull()
    expect(parseISODate('2026-10-17')).toBeInstanceOf(Date)
  })
  it('daysUntil mengabaikan jam pada hari ini', () => {
    expect(daysUntil('2026-10-17', today)).toBe(0)
    expect(daysUntil('2026-10-18', today)).toBe(1)
    expect(daysUntil('2026-10-14', today)).toBe(-3)
    expect(daysUntil('bukan-tanggal', today)).toBeNull()
  })
  it('describeDeadline memberi teks Indonesia yang tepat', () => {
    expect(describeDeadline(-2)).toBe('Terlambat 2 hari')
    expect(describeDeadline(0)).toBe('Hari ini')
    expect(describeDeadline(1)).toBe('Besok')
    expect(describeDeadline(6)).toBe('6 hari lagi')
  })
  it('deadlineTone menentukan nada visual', () => {
    expect(deadlineTone(-1, 'todo')).toBe('overdue')
    expect(deadlineTone(2, 'doing')).toBe('soon')
    expect(deadlineTone(7, 'todo')).toBe('normal')
    expect(deadlineTone(-5, 'done')).toBe('done')
  })
})
