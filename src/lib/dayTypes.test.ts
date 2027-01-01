import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, dayTypesFor } from './dayTypes'
import type { DayLog } from './types'

const day = (over: Partial<DayLog> = {}): DayLog => ({
  date: '2026-09-07',
  entries: [],
  ...over,
})
const lifts = [{ id: 'a', exerciseId: 'db-row', ts: 0, sets: [{ kg: 22, reps: 10 }] }]

describe('dayTypesFor', () => {
  it('falls back to the weekly run calendar: Thứ 3 and Chủ nhật', () => {
    expect(dayTypesFor('2026-09-08', DEFAULT_SETTINGS)).toEqual(['run']) // Tuesday
    expect(dayTypesFor('2026-09-06', DEFAULT_SETTINGS)).toEqual(['run']) // Sunday
    expect(dayTypesFor('2026-09-07', DEFAULT_SETTINGS)).toEqual([]) // Monday
  })

  it('lets the old isRunDay flag override the calendar', () => {
    expect(dayTypesFor('2026-09-07', DEFAULT_SETTINGS, day({ isRunDay: true }))).toEqual(['run'])
    expect(dayTypesFor('2026-09-08', DEFAULT_SETTINGS, day({ isRunDay: false }))).toEqual([])
  })

  it('takes the explicit choice over anything derived', () => {
    // 2026-09-08 là thứ 3, mặc định là ngày chạy — lựa chọn tay phải thắng
    expect(dayTypesFor('2026-09-08', DEFAULT_SETTINGS, day({ dayTypes: ['rest'] }))).toEqual([
      'rest',
    ])
  })

  it('infers a lift day, never a rest day, from a logged workout', () => {
    expect(dayTypesFor('2026-09-07', DEFAULT_SETTINGS, day({ lifts }))).toEqual(['lift'])
  })

  it('drops the lift label on a turbo day', () => {
    const turbo = day({ dayTypes: ['run', 'lift'], turbo: true, lifts })
    expect(dayTypesFor('2026-09-07', DEFAULT_SETTINGS, turbo)).toEqual(['run'])
  })
})
