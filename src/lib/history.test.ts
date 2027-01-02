import { describe, expect, it } from 'vitest'
import { parseDateKey } from './dates'
import { DEFAULT_SETTINGS } from './dayTypes'
import { lastNDays } from './format'
import { calendarCells, historyDays, historyNote } from './history'
import type { AppData, DayLog, Exercise, LiftEntry } from './types'

const ex = (id: string, mode: Exercise['mode'], group: Exercise['group']) =>
  [id, { id, name: id, mode, group }] as unknown as [string, Exercise]
const EX = new Map([ex('bench', 'gym', 'chest'), ex('pull-up', 'calisthenic', 'back')])
const lift = (exerciseId: string, kg: number, reps: number): LiftEntry =>
  ({ id: exerciseId, exerciseId, sets: [{ kg, reps }] }) as LiftEntry
const data = (days: Record<string, Partial<DayLog>>) =>
  ({ settings: DEFAULT_SETTINGS, days, workoutTemplates: [] }) as unknown as AppData
const run = { distanceKm: 5, durationSec: 1800, source: 'manual', burnKcal: 300 } as DayLog['run']
const walk = { minutes: 20, burnKcal: 120 } as DayLog['walk']

const one = (day?: Partial<DayLog>) =>
  historyDays(data(day ? { '2026-12-30': day } : {}), ['2026-12-30'], EX)[0]

describe('historyDays', () => {
  it('mỗi loại đã tập là một màu, đúng thứ tự', () => {
    const d = one({ lifts: [lift('pull-up', 0, 8), lift('bench', 40, 10)], run, walk })
    expect(d.acts).toEqual(['gym', 'calisthenic', 'run'])
    expect(d.title).toMatch(/, calisthenic, chạy bộ$/)
    expect(d).toMatchObject({ sets: 2, km: 5, walkMin: 20, kcal: 420 })
  })

  it('đi bộ chỉ là loại riêng khi ngày đó không tập gì khác', () => {
    expect(one({ walk })).toMatchObject({ acts: ['walk'], title: 'Đi bộ dốc' })
    expect(one({ run, walk }).acts).toEqual(['run'])
  })

  it('ngày không có gì thì trống, kể cả ngày có lịch chạy', () => {
    expect(one()).toMatchObject({ acts: [], title: '', sets: 0, runDay: false })
    expect(historyDays(data({}), ['2026-12-29'], EX)[0]).toMatchObject({ acts: [], runDay: true })
  })
})

describe('historyNote', () => {
  const today = '2026-12-31'
  it('so với đúng ngần ấy ngày trước đó', () => {
    const d = data({ '2026-12-31': { run }, '2026-12-25': { run }, '2026-12-24': { run } })
    expect(historyNote(d, 7, today)).toBe('7 ngày trước đó tập 1 ngày, đang hơn 1.')
    expect(historyNote(data({ '2026-12-24': { run } }), 7, today)).toBe(
      '7 ngày trước đó tập 1 ngày, đang kém 1.',
    )
    expect(historyNote(data({ '2026-12-31': { run }, '2026-10-01': { run } }), 7, today)).toBe(
      '7 ngày trước đó không tập ngày nào, đang hơn 1.',
    )
  })

  it('chưa có gì trước đó thì không so', () => {
    expect(historyNote(data({ '2026-12-31': { run } }), 30, today)).toBe(
      'Chưa có 30 ngày trước đó để so.',
    )
    expect(historyNote(data({}), 7, today)).toMatch(/buổi đầu tiên/)
  })
})

describe('calendarCells', () => {
  const day = (d: string) => parseDateKey(d).getDay()
  it('30 ngày thì ngày nào rơi đúng cột thứ nấy, bắt đầu từ thứ Hai', () => {
    const cells = calendarCells(lastNDays(30, '2026-12-31'), day)
    cells.forEach((d, i) => d && expect((day(d) + 6) % 7).toBe(i % 7))
    expect(cells.filter(Boolean)).toHaveLength(30)
  })
  it('7 ngày là một hàng trọn', () => {
    expect(calendarCells(lastNDays(7, '2026-12-31'), day)).toHaveLength(7)
  })
})
