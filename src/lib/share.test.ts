import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './dayTypes'
import { groupTitle, shareData, shareMonth, shareRun, shareSession, shortName } from './share'
import { CARDS, cardReady, scooterGrid } from './shareCards'
import type { AppData, DayLog, Exercise, LiftEntry, LiftSet } from './types'

const ex = (id: string, name: string, x: Partial<Exercise>): [string, Exercise] => [
  id,
  { id, name, mode: 'gym', group: 'back', gear: 'stack', ...x } as Exercise,
]
const EX = new Map([
  ex('row', 'Machine Low Row — Mid-Lat', { perSide: true }),
  ex('curl', 'Cable Biceps Curl', { group: 'biceps' }),
  ex('pull', 'Pull-Up', { mode: 'calisthenic', gear: 'body' }),
])
const lift = (exerciseId: string, sets: LiftSet[]): LiftEntry =>
  ({ id: exerciseId, exerciseId, sets }) as LiftEntry
const same = (kg: number, reps: number, count: number): LiftSet[] =>
  Array.from({ length: count }, () => ({ kg, reps }))
const run = { distanceKm: 6.4, durationSec: 2440, source: 'manual' } as DayLog['run']
const app = (days: Record<string, Partial<DayLog>>, templates: unknown[] = []) =>
  ({
    settings: { ...DEFAULT_SETTINGS, weightKg: 60 },
    days: Object.fromEntries(Object.entries(days).map(([date, d]) => [date, { date, ...d }])),
    workoutTemplates: templates,
  }) as unknown as AppData

const BEFORE = { lifts: [lift('row', same(30, 10, 4)), lift('curl', same(20, 12, 3))] }
const TODAY = { lifts: [lift('row', same(30, 11, 4)), lift('curl', same(22.5, 10, 3))] }

describe('tên trên thẻ', () => {
  it('gọi buổi theo nhóm cơ bằng tiếng Anh', () => {
    expect(groupTitle(['back', 'biceps'], 'gym')).toBe('Back & biceps')
    expect(groupTitle(['back', 'legs', 'abs', 'chest'], 'gym')).toBe('Back, legs & 2 more')
    expect(groupTitle([], 'calisthenic')).toBe('Calisthenics')
  })

  it('bỏ tên máy, giữ phần nói lên bài tập', () => {
    expect(shortName('Machine Low Row — Mid-Lat')).toBe('Low Row')
    expect(shortName('Seated Cable Row')).toBe('Cable Row')
    expect(shortName('Smith Machine Squat')).toBe('Smith Squat')
    expect(shortName('Smith Machine Shoulder Press')).toBe('Shoulder Press')
    expect(shortName('Plank')).toBe('Plank')
    expect(shortName('Đẩy ngực ngang bằng máy nghiêng')).toBe('Đẩy ngực ngang bằng')
  })
})

describe('shareSession', () => {
  it('số liệu một buổi, viết kiểu tiếng Anh dù buổi mẫu đặt tên tiếng Việt', () => {
    const template = { name: 'Lưng & tay trước', mode: 'gym', items: [{ exerciseId: 'row', sets: 4 }] }
    const s = shareSession(
      app({ '2026-12-25': BEFORE, '2027-01-01': TODAY }, [template]),
      '2027-01-01',
      'gym',
      EX,
    )!
    expect(s).toMatchObject({ title: 'Back & biceps', unit: 'kg', total: 3315, sets: 7 })
    expect(s.beat).toEqual({ total: 3120, diff: 195 })
    expect(s.items[0]).toMatchObject({ load: '30 × 11', detail: '4 × 30 kg × 11, both sides' })
    expect(s.items.reduce((sum, i) => sum + i.value, 0)).toBe(s.total)
    expect(s.bars).toEqual([60, 60, 60, 60, 22.5, 22.5, 22.5])
    // kỷ lục tăng mạnh nhất theo tỉ lệ
    expect(s.top).toMatchObject({ record: true, name: 'Cable Biceps Curl', big: '22.5', small: 'KG × 10' })
  })

  it('không khoe khi kém buổi trước hoặc khác nhóm cơ', () => {
    const worse = app({ '2026-12-25': TODAY, '2027-01-01': BEFORE })
    expect(shareSession(worse, '2027-01-01', 'gym', EX)).toMatchObject({
      beat: undefined,
      top: { record: false },
    })
    const other = app({ '2026-12-25': { lifts: [BEFORE.lifts[0]] }, '2027-01-01': TODAY })
    expect(shareSession(other, '2027-01-01', 'gym', EX)!.beat).toBeUndefined()
  })

  it('calisthenic đếm rep, không để lộ cân nặng', () => {
    const s = shareSession(
      app({ '2027-01-01': { lifts: [lift('pull', [...same(0, 8, 2), { kg: 0, reps: 10 }])] } }),
      '2027-01-01',
      'calisthenic',
      EX,
    )!
    expect(s).toMatchObject({ unit: 'reps', total: 26, bars: [8, 8, 10] })
    expect(s.items[0]).toMatchObject({ load: '10 reps', detail: '3 sets, best 10 reps', value: 26 })
    expect(s.top).toMatchObject({ big: '10', small: 'REPS', note: 'Best set of the day' })
    expect(cardReady('scooter', { session: s, months: [] })).toBe(false)
  })
})

describe('shareRun', () => {
  it('đổi ra vòng sân', () => {
    expect(shareRun(app({ a: { run } }), 'a')).toMatchObject({
      km: '6.4',
      laps: 16,
      exact: true,
      time: '40:40',
      pace: '6:21 /km',
    })
    const odd = { ...run!, distanceKm: 5.1, durationSec: 0 }
    expect(shareRun(app({ a: { run: odd } }), 'a')).toMatchObject({
      laps: 13,
      exact: false,
      time: undefined,
      pace: undefined,
    })
  })
})

describe('shareMonth', () => {
  it('xếp đúng cột thứ, chỉ cộng tạ phòng gym', () => {
    const d = app({
      '2026-12-01': TODAY,
      '2026-12-03': { lifts: [lift('pull', same(0, 10, 3))], run },
    })
    const m = shareMonth(d, '2026-12', EX, '2027-01-02')!
    expect(m).toMatchObject({ name: 'December 2026', offset: 1, trained: 2, kg: 3315, km: 6.4 })
    expect(m.days).toHaveLength(31)
    expect(m.days[2]).toEqual(['calisthenic', 'run'])
    expect(shareMonth(d, '2026-11', EX)).toBeUndefined()
  })

  it('ngày chưa tới thì để trống', () => {
    const m = shareMonth(app({ '2027-01-01': TODAY }), '2027-01', EX, '2027-01-02')!
    expect(m.days.slice(0, 3)).toEqual([['gym'], [], null])
  })
})

describe('shareData', () => {
  const d = app({ '2026-12-20': { run }, '2026-12-25': BEFORE, '2027-01-02': TODAY })
  it('buổi đang tập dở thì chưa chia sẻ', () => {
    expect(shareData(d, '2027-01-02', 'gym', EX, '2027-01-02').session).toBeUndefined()
  })

  it('mở từ Lịch sử: buổi gần nhất của mỗi loại, đầu tháng mở tháng trước', () => {
    const s = shareData(d, '2027-01-02', 'month', EX, '2027-01-02')
    expect(s.session?.date).toBe('2026-12-25')
    expect(s.run?.date).toBe('2026-12-20')
    expect(s.months.map((m) => m.key)).toEqual(['2026-12', '2027-01'])
    expect(CARDS.filter((c) => cardReady(c.id, s))).toHaveLength(8)
  })

  it('mở từ một buổi: không lấy buổi của ngày khác', () => {
    const s = shareData(d, '2026-12-25', 'gym', EX, '2027-01-02')
    expect(s.run).toBeUndefined()
    expect(s.months.map((m) => m.key)).toEqual(['2026-12'])
  })
})

it('xe máy luôn nằm gọn trong khung', () => {
  for (const count of [1, 3, 10, 73, 250]) {
    const { cols, k } = scooterGrid(count, 474, 300)
    expect(cols * 71 * k).toBeLessThanOrEqual(474.01)
    expect(Math.ceil(count / cols) * 55 * k).toBeLessThanOrEqual(300.01)
  }
})
