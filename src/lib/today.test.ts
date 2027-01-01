import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './dayTypes'
import { planWithTargets, targetSets } from './lift'
import {
  beatNote,
  dayPlan,
  daysBetween,
  daysSinceGroup,
  fullDate,
  recentRuns,
  restDays,
  sessionToBeat,
  shortLoad,
  suggestWorkout,
  weekLeft,
  weekOf,
  weekTotals,
  workoutName,
  workoutOptions,
  workoutRows,
  workoutTitle,
} from './today'
import type { AppData, DayLog, Exercise, LiftEntry, WorkoutTemplate } from './types'

const ex = (id: string, group: Exercise['group'], patch: Partial<Exercise> = {}): Exercise => ({
  id,
  name: id,
  group,
  mode: 'gym',
  gear: 'stack',
  ...patch,
})
const EX = [
  ex('pulldown', 'back'),
  ex('row', 'back'),
  ex('curl', 'biceps'),
  ex('bench', 'chest'),
  ex('pushdown', 'triceps'),
  ex('squat', 'legs'),
  ex('crunch', 'abs'),
  ex('pullup', 'back', { mode: 'calisthenic', gear: 'body' }),
]
const map = new Map(EX.map((e) => [e.id, e]))

const entry = (id: string, ...sets: [number, number][]): LiftEntry => ({
  id,
  exerciseId: id,
  ts: 0,
  sets: sets.map(([kg, reps]) => ({ kg, reps })),
})
const tpl = (name: string, ...items: [string, number][]): WorkoutTemplate => ({
  id: name,
  name,
  mode: 'gym',
  items: items.map(([exerciseId, sets]) => ({ exerciseId, sets })),
})
function app(days: Record<string, Partial<DayLog>>, patch: Partial<AppData> = {}): AppData {
  return {
    version: 4,
    settings: { ...DEFAULT_SETTINGS },
    customExercises: [],
    days: Object.fromEntries(
      Object.entries(days).map(([date, d]) => [date, { date, entries: [], ...d }]),
    ),
    workoutTemplates: [],
    restSec: {},
    customFoods: [],
    templates: [],
    lastAmounts: {},
    lastCosts: {},
    recent: {},
    ...patch,
  }
}
const run = (distanceKm: number, durationSec: number) => ({
  distanceKm,
  durationSec,
  source: 'manual' as const,
})

// Thứ Sáu
const FRI = '2027-01-01'

describe('ngày tháng', () => {
  it('đếm ngày qua năm mới', () => {
    expect(daysBetween('2026-12-25', FRI)).toBe(7)
  })
  it('viết ngày đầy đủ', () => {
    expect(fullDate(FRI)).toBe('Thứ Sáu, 1 tháng 1')
    expect(fullDate('2027-01-03')).toBe('Chủ nhật, 3 tháng 1')
  })
})

describe('tuần', () => {
  const data = app({
    '2026-12-28': { lifts: [entry('bench', [50, 10])] },
    '2026-12-29': { run: run(6.2, 2418) },
    '2026-12-30': { lifts: [entry('pullup', [0, 10])] },
    '2026-12-31': { dayTypes: ['rest'] },
  })
  it('chạy từ T2 tới CN và đánh dấu ngày có tập', () => {
    const week = weekOf(data, FRI)
    expect(week.map((d) => d.label)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'])
    expect(week.map((d) => d.done)).toEqual([true, true, true, false, false, false, false])
  })
  it('tổng tạ chỉ tính gym, không cộng cân nặng cơ thể của bài thể trọng', () => {
    expect(weekTotals(data, FRI, map)).toEqual({ kg: 500, km: 6.2 })
  })
  it('nhắc số buổi còn thiếu', () => {
    const goal = (weeklyGoal: number) => ({ ...data, settings: { ...data.settings, weeklyGoal } })
    expect(weekLeft(goal(3), FRI)).toBe('Đủ mục tiêu tuần này rồi.')
    expect(weekLeft(goal(4), FRI)).toBe('Còn một buổi: chạy bộ Chủ nhật.')
    expect(weekLeft(goal(4), '2027-01-02')).toBe('Còn một buổi: chạy bộ ngày mai.')
    expect(weekLeft(goal(6), FRI)).toBe('Còn 3 buổi, tuần còn 2 ngày.')
    expect(weekLeft(goal(6), '2027-01-03')).toBe('Tuần này dừng ở 3 buổi.')
  })
})

describe('mục tiêu từng bài', () => {
  const pairs = (e: Exercise, ...sets: [number, number][]) =>
    targetSets(e, entry('x', ...sets).sets).map((s) => [s.kg, s.reps])
  const row = map.get('row')!

  it('thêm một rep cho set nặng nhất, set khởi động giữ nguyên', () => {
    expect(pairs(row, [30, 12], [45, 10], [45, 10], [45, 8])).toEqual([
      [30, 12],
      [45, 11],
      [45, 11],
      [45, 8],
    ])
  })
  it('đủ 12 rep thì lên một nấc tạ và lùi về 10', () => {
    expect(pairs(row, [40, 12])).toEqual([[42.5, 10]])
    expect(pairs({ ...row, kgStep: 5 }, [40, 12])).toEqual([[45, 10]])
  })
  it('người tập rep cao không bị kéo thẳng về 10 rep', () => {
    expect(pairs(row, [40, 20])).toEqual([[42.5, 18]])
  })
  it('tay không thì chỉ thêm rep', () => {
    expect(pairs(map.get('pullup')!, [0, 15])).toEqual([[0, 16]])
  })
  it('bài chưa tập bao giờ thì để trống, bài đã xoá thì bỏ', () => {
    const gone = new Map(map).set('curl', { ...map.get('curl')!, deleted: true })
    expect(
      planWithTargets(app({}), tpl('A', ['row', 2], ['curl', 3]), FRI, gone),
    ).toEqual([{ exerciseId: 'row', sets: [{ kg: 0, reps: 0 }, { kg: 0, reps: 0 }] }])
  })
})

describe('gợi ý buổi', () => {
  const days = {
    '2026-12-25': { lifts: [entry('row', [45, 10]), entry('curl', [20, 10])] },
    '2026-12-28': { lifts: [entry('bench', [50, 10]), entry('pushdown', [20, 10])] },
    '2026-12-30': { lifts: [entry('squat', [60, 10]), entry('crunch', [10, 15])] },
  }
  const templates = [
    tpl('Chân', ['squat', 4]),
    tpl('Ngực', ['bench', 4], ['pushdown', 3]),
    tpl('Lưng', ['row', 4], ['curl', 3], ['crunch', 1]),
  ]

  it('số ngày nghỉ của từng nhóm, không kể chính ngày đang xem', () => {
    expect(daysSinceGroup(app(days), FRI, map)).toEqual({
      back: 7,
      biceps: 7,
      chest: 4,
      triceps: 4,
      legs: 2,
      abs: 2,
    })
    expect(daysSinceGroup(app(days), '2026-12-28', map)).toEqual({ back: 3, biceps: 3 })
  })
  it('nhóm phụ chen một bài không tính', () => {
    const since = daysSinceGroup(app(days), FRI, map)
    expect(restDays(templates[2].items, since, map)).toBe(7)
    expect(restDays([{ exerciseId: 'pulldown', sets: 3 }], {}, map)).toBeNull()
  })
  it('buổi mẫu nghỉ lâu nhất lên trước', () => {
    const o = workoutOptions(app(days, { workoutTemplates: templates }), FRI, map)
    expect(o.from).toBe('template')
    expect(o.list.map((w) => [w.name, w.rest])).toEqual([
      ['Lưng', 7],
      ['Ngực', 4],
      ['Chân', 2],
    ])
    expect(suggestWorkout(o, 'gym')?.name).toBe('Lưng')
    expect(suggestWorkout(o, 'calisthenic')).toBeUndefined()
  })
  it('buổi mẫu chỉ còn bài đã xoá thì không gợi ý', () => {
    const gone = new Map(map).set('squat', { ...map.get('squat')!, deleted: true })
    const o = workoutOptions(app(days, { workoutTemplates: templates }), FRI, gone)
    expect(o.list.map((w) => w.name)).toEqual(['Lưng', 'Ngực'])
  })
  it('chưa có mẫu thì lấy buổi gần đây, bỏ buổi trùng nhóm cơ', () => {
    const o = workoutOptions(
      app({ ...days, '2026-12-18': { lifts: [entry('pulldown', [40, 10]), entry('curl', [20, 8])] } }),
      FRI,
      map,
    )
    expect(o.from).toBe('recent')
    expect(o.list.map((w) => w.name)).toEqual(['Lưng & tay trước', 'Ngực & tay sau', 'Chân & bụng'])
    expect(o.list[0].items.map((i) => i.exerciseId)).toEqual(['row', 'curl'])
  })
  it('chưa tập gì thì không có gợi ý', () => {
    expect(workoutOptions(app({}), FRI, map).list).toEqual([])
  })
})

describe('tên buổi', () => {
  it('ghép nhóm cơ', () => {
    expect(workoutTitle([])).toBe('')
    expect(workoutTitle(['legs'])).toBe('Chân')
    expect(workoutTitle(['back', 'shoulder', 'biceps'])).toBe('Lưng, vai & tay trước')
    expect(workoutTitle(['back', 'shoulder', 'biceps', 'abs'])).toBe('Lưng, vai & 2 nhóm khác')
  })
  it('trùng phần lớn bài của buổi mẫu thì gọi theo tên mẫu', () => {
    const data = app({}, { workoutTemplates: [tpl('Lưng của tôi', ['row', 3], ['curl', 3])] })
    const items = (...ids: string[]) => ids.map((id) => entry(id, [1, 1]))
    expect(workoutName(data, 'gym', items('row', 'curl', 'crunch'), map)).toBe('Lưng của tôi')
    expect(workoutName(data, 'gym', items('row', 'squat', 'crunch'), map)).not.toBe('Lưng của tôi')
  })
})

describe('trạng thái của ngày', () => {
  const at = (day: Partial<DayLog> | undefined, date = FRI, today = FRI) =>
    dayPlan(app(day ? { [date]: day } : {}), date, map, today)
  const lift = [entry('row', [45, 10])]
  const cal = [entry('pullup', [0, 10])]
  const r = run(5, 1800)
  const TUE = '2026-12-29'

  it('chưa chọn gì: hôm nay thì gợi ý, ngày đã qua là ngày nghỉ', () => {
    expect(at(undefined)).toEqual({ main: 'open', others: [] })
    expect(at(undefined, '2026-12-31').main).toBe('rest')
    expect(at({ dayTypes: ['rest'] }).main).toBe('rest')
  })
  it('ngày chạy theo lịch', () => {
    expect(at(undefined, TUE, TUE).main).toEqual({ act: 'run', state: 'todo' })
    expect(at({ run: r }, TUE, TUE)).toEqual({ main: { act: 'run', state: 'done' }, others: [] })
  })
  it('buổi gym đi từ kế hoạch tới đang tập tới xong', () => {
    expect(at({ plan: [lift[0]], dayTypes: ['lift'] }).main).toEqual({ act: 'gym', state: 'todo' })
    expect(at({ lifts: lift }).main).toEqual({ act: 'gym', state: 'active' })
    expect(at({ lifts: lift, liftDone: ['gym'] }).main).toEqual({ act: 'gym', state: 'done' })
    expect(at({ lifts: lift }, '2026-12-31').main).toEqual({ act: 'gym', state: 'done' })
  })
  it('kế hoạch bỏ dở của ngày đã qua không treo lại', () => {
    expect(at({ plan: [lift[0]], dayTypes: ['lift'] }, '2026-12-31').main).toBe('rest')
  })
  it('lỡ tập gym vào ngày chạy theo lịch: gym là chính', () => {
    expect(at({ lifts: lift, liftDone: ['gym'] }, TUE, TUE)).toEqual({
      main: { act: 'gym', state: 'done' },
      others: [{ act: 'run', state: 'todo' }],
    })
    // đã qua rồi thì không nhắc chạy nữa
    expect(at({ lifts: lift }, TUE, FRI).others).toEqual([])
  })
  it('Turbo: chạy trước, xong rồi tới calisthenic', () => {
    const turbo = { dayTypes: ['run' as const], turbo: true }
    expect(at(turbo)).toEqual({
      main: { act: 'run', state: 'todo' },
      others: [{ act: 'calisthenic', state: 'todo' }],
    })
    expect(at({ ...turbo, run: r })).toEqual({
      main: { act: 'calisthenic', state: 'todo' },
      others: [{ act: 'run', state: 'done' }],
    })
    expect(at({ ...turbo, run: r, lifts: cal, liftDone: ['calisthenic'] })).toEqual({
      main: { act: 'calisthenic', state: 'done' },
      others: [{ act: 'run', state: 'done' }],
    })
  })
})

describe('so với lần trước', () => {
  const data = app({
    '2026-12-20': { lifts: [entry('bench', [50, 10])] },
    '2026-12-25': { lifts: [entry('row', [45, 10], [45, 10]), entry('curl', [20, 12])] },
  })
  const today = [entry('row', [45, 11], [45, 10]), entry('curl', [20, 12])]

  it('từng bài: vượt, bằng, mới', () => {
    const rows = workoutRows(data, FRI, [], [...today, entry('squat', [60, 8])], map)
    expect(rows.map((r) => [r.ex.id, r.verdict])).toEqual([
      ['row', 'up'],
      ['curl', 'same'],
      ['squat', 'new'],
    ])
    expect(rows[0].last).toEqual({ kg: 45, reps: 10 })
  })
  it('bài trong kế hoạch chưa có số thì để trống mục tiêu', () => {
    const [r] = workoutRows(data, FRI, [{ exerciseId: 'squat', sets: [{ kg: 0, reps: 0 }] }], [], map)
    expect(r).toMatchObject({ sets: 1, logged: false, now: undefined, last: undefined })
  })
  it('cả buổi: hơn đúng phần chênh', () => {
    expect(sessionToBeat(data, 'gym', FRI, today, map)).toMatchObject({
      date: '2026-12-25',
      volume: 1140,
      diff: 45,
      part: '',
    })
  })
  it('đang tập dở thì báo còn thiếu so với cả buổi trước', () => {
    const beat = sessionToBeat(data, 'gym', FRI, today, map, [today[0]])
    expect(beat).toMatchObject({ volume: 1140, diff: -195 })
  })
  it('chỉ chung một phần nhóm cơ thì nói rõ phần nào', () => {
    const beat = sessionToBeat(data, 'gym', FRI, [entry('row', [50, 10])], map)
    expect(beat).toMatchObject({ volume: 900, diff: -400, part: 'lưng' })
  })
  it('không có buổi cùng nhóm cơ', () => {
    expect(sessionToBeat(data, 'gym', FRI, [entry('squat', [60, 8])], map)).toBeUndefined()
  })
})

describe('chạy', () => {
  it('mới nhất trước, bỏ ngày sau ngày đang xem', () => {
    const data = app({
      '2026-12-22': { run: run(5.5, 2173) },
      '2026-12-29': { run: run(6.2, 2418) },
      '2026-12-30': { run: run(0, 0) },
      '2027-01-03': { run: run(8, 3000) },
    })
    expect(recentRuns(data, FRI, 4).map((r) => r.date)).toEqual(['2026-12-29', '2026-12-22'])
  })
})

describe('chữ trên bảng điểm', () => {
  const beat = { date: '2026-12-25', volume: 7080, diff: -2460, pct: -34.7, part: '' }

  it('đổi câu theo chặng của buổi', () => {
    expect(beatNote(beat, 'gym', false, 'todo')).toBe('Tổng tạ buổi 25/12. Hôm nay vượt qua nó.')
    expect(beatNote(beat, 'gym', true, 'todo')).toBe('Tổng tạ buổi 25/12.')
    expect(beatNote(beat, 'gym', false, 'active')).toBe('Còn 2.460 kg nữa là bằng buổi 25/12.')
    expect(beatNote({ ...beat, diff: 300, part: 'lưng' }, 'gym', false, 'active')).toBe(
      'Đã hơn buổi 25/12 được 300 kg phần lưng.',
    )
    expect(beatNote({ ...beat, diff: 672, pct: 9.5 }, 'gym', false, 'done')).toBe(
      'Hơn 672 kg so với buổi 25/12, tức 10%.',
    )
    expect(beatNote({ ...beat, diff: 0.3 }, 'gym', false, 'done')).toBe('Bằng đúng buổi 25/12.')
    expect(beatNote(undefined, 'gym', false, 'done')).toMatch(/lấy làm mốc/)
  })

  it('bài thể trọng đọc theo rep, đeo tạ thì kèm số kg thêm', () => {
    expect(shortLoad(map.get('row')!, { kg: 47.5, reps: 12 })).toBe('47,5 × 12')
    expect(shortLoad(map.get('pullup')!, { kg: 0, reps: 8 })).toBe('8 rep')
    expect(shortLoad(map.get('pullup')!, { kg: 8, reps: 5 })).toBe('+8 × 5')
  })
})
