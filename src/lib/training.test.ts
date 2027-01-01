import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './dayTypes'
import { periodNote, periodTitle, runTotals, type PeriodScore } from './training'
import type { AppData } from './types'

const score = (x: Partial<PeriodScore>): PeriodScore => ({
  period: 'week',
  current: 8100,
  previous: 9000,
  sessions: 3,
  first: '2026-11-08',
  last: { date: '2026-12-26', value: 6720 },
  format: (v) => `${v} kg`,
  verb: 'tập',
  ...x,
})

describe('periodTitle', () => {
  it('ghép kỳ vào tên, xem tất cả thì thành tổng', () => {
    expect(periodTitle('Volume', 'week')).toBe('Volume tuần này')
    expect(periodTitle('Volume ngực', 'month')).toBe('Volume ngực tháng này')
    expect(periodTitle('Quãng đường', 'all')).toBe('Tổng quãng đường')
  })
})

describe('periodNote', () => {
  it('nêu số của kỳ trước và đang hơn hay kém', () => {
    expect(periodNote(score({}))).toBe('Cùng lúc tuần trước 9000 kg, đang kém 10%.')
    expect(periodNote(score({ period: 'month', current: 9900 }))).toBe(
      'Cùng lúc tháng trước 9000 kg, đang hơn 10%.',
    )
  })

  it('chênh chưa tới 0,05% là bằng', () => {
    expect(periodNote(score({ current: 9001 }))).toBe('Cùng lúc tuần trước 9000 kg, đang bằng.')
  })

  it('kỳ này chưa tập thì không báo "kém 100%"', () => {
    expect(periodNote(score({ current: 0, sessions: 0 }))).toBe(
      'Tuần này chưa tập. Cùng lúc tuần trước đã có 9000 kg.',
    )
    expect(periodNote(score({ current: 0, sessions: 0, previous: 0 }))).toBe(
      'Tuần này chưa tập. Lần gần nhất T7 26/12: 6720 kg.',
    )
  })

  it('kỳ trước trống thì không chia cho 0', () => {
    expect(periodNote(score({ previous: 0 }))).toBe('3 buổi. Cùng lúc tuần trước chưa tập.')
  })

  it('xem tất cả thì ghi số buổi và từ bao giờ', () => {
    expect(periodNote(score({ period: 'all', previous: null, sessions: 32 }))).toBe(
      '32 buổi từ tháng 11/2026.',
    )
  })
})

describe('runTotals', () => {
  const run = (date: string, distanceKm: number) => ({
    [date]: { date, entries: [], run: { distanceKm, durationSec: 0, source: 'manual' as const } },
  })
  const data = {
    settings: DEFAULT_SETTINGS,
    days: {
      ...run('2026-12-22', 5),
      ...run('2026-12-26', 9), // thứ Bảy tuần trước: sau thời điểm đang so
      ...run('2026-12-29', 6),
      ...run('2026-12-30', 0),
      ...run('2027-01-01', 4),
    },
  } as unknown as AppData

  it('tuần: chỉ so tới cùng thứ của tuần trước', () => {
    expect(runTotals(data, 'week', '2027-01-01')).toEqual({
      current: { km: 10, sessions: 2 },
      previous: { km: 5, sessions: 1 },
    })
  })

  it('tháng và tất cả', () => {
    expect(runTotals(data, 'month', '2027-01-01').current).toEqual({ km: 4, sessions: 1 })
    expect(runTotals(data, 'all', '2027-01-01')).toEqual({
      current: { km: 24, sessions: 4 },
      previous: null,
    })
  })
})
