// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../data/exercises'
import { dayTypesFor } from './dayTypes'
import {
  activeExercises,
  allExercises,
  blankData,
  chooseRest,
  chooseRun,
  chooseWorkout,
  deleteExercises,
  exerciseMap,
  exportJSON,
  importJSON,
  isOverriddenSeedExercise,
  replaceAll,
  resetExercise,
  restoreExercise,
  saveExercise,
  store,
} from './storage'
import type { DayLog, LiftEntry } from './types'

const TODAY = '2027-01-01'
const gym = SEED_EXERCISES.filter((e) => e.mode === 'gym')
const cal = SEED_EXERCISES.filter((e) => e.mode === 'calisthenic')
const [a, b] = gym

const log = (id: string): LiftEntry => ({ id, exerciseId: id, ts: 0, sets: [{ kg: 40, reps: 10 }] })
const plan = (id: string) => ({ exerciseId: id, sets: [{ kg: 40, reps: 11 }] })
const day = (date: string, patch: Partial<DayLog> = {}): DayLog => ({ date, entries: [], ...patch })
const run = { distanceKm: 5, durationSec: 1800, source: 'manual' as const }
const activeIds = () => activeExercises().map((e) => e.id)
const at = (date = TODAY) => store.get().days[date]

beforeEach(() => replaceAll(blankData()))

describe('xoá bài khỏi app', () => {
  it('bài có sẵn biến khỏi danh sách nhưng lịch sử vẫn tra được tên', () => {
    replaceAll({ ...blankData(), days: { '2026-12-01': day('2026-12-01', { lifts: [log(a.id)] }) } })
    deleteExercises([a.id], TODAY)
    expect(activeIds()).not.toContain(a.id)
    expect(activeIds()).toHaveLength(SEED_EXERCISES.length - 1)
    expect(exerciseMap().get(a.id)).toMatchObject({ name: a.name, group: a.group, deleted: true })
    expect(at('2026-12-01').lifts).toHaveLength(1)
  })

  it('khôi phục bài có sẵn không để lại bản ghi đè', () => {
    deleteExercises([a.id, b.id], TODAY)
    restoreExercise(a.id)
    expect(activeIds()).toContain(a.id)
    expect(activeIds()).not.toContain(b.id)
    expect(isOverriddenSeedExercise(a.id)).toBe(false)
  })

  it('khôi phục bài đã đổi tên thì giữ tên mới', () => {
    saveExercise({ ...a, name: 'Tên của tôi', subs: a.subs ?? [] })
    deleteExercises([a.id], TODAY)
    restoreExercise(a.id)
    expect(activeExercises().find((e) => e.id === a.id)?.name).toBe('Tên của tôi')
    resetExercise(a.id)
    expect(exerciseMap().get(a.id)?.name).toBe(a.name)
  })

  it('xoá rồi khôi phục bài tự thêm', () => {
    const id = saveExercise({ name: 'Bài riêng', group: 'back', subs: [], mode: 'gym', gear: 'bar' })
    deleteExercises([id], TODAY)
    expect(activeIds()).not.toContain(id)
    expect(allExercises().find((e) => e.id === id)?.name).toBe('Bài riêng')
    restoreExercise(id)
    expect(allExercises().find((e) => e.id === id)).toMatchObject({ custom: true })
    expect(activeIds()).toContain(id)
  })

  it('sửa bài đã xoá không làm nó sống lại', () => {
    deleteExercises([a.id], TODAY)
    saveExercise({ ...a, name: 'Đổi tên', subs: [] })
    expect(exerciseMap().get(a.id)).toMatchObject({ name: 'Đổi tên', deleted: true })
  })

  it('gỡ khỏi kế hoạch hôm nay, giữ set đã tập và kế hoạch cũ', () => {
    replaceAll({
      ...blankData(),
      days: {
        '2026-12-31': day('2026-12-31', { plan: [plan(a.id)] }),
        [TODAY]: day(TODAY, { lifts: [log(a.id)], plan: [plan(a.id), plan(b.id)] }),
      },
    })
    const old = at('2026-12-31')
    deleteExercises([a.id], TODAY)
    expect(at().plan?.map((p) => p.exerciseId)).toEqual([b.id])
    expect(at().lifts).toHaveLength(1)
    // ngày không đổi phải giữ nguyên tham chiếu, không thì mọi ngày bị đẩy lên Supabase
    expect(at('2026-12-31')).toBe(old)
  })

  it('dấu xoá đi theo file backup', () => {
    deleteExercises([a.id], TODAY)
    const raw = exportJSON()
    replaceAll(blankData())
    expect(importJSON(raw)).toEqual({ ok: true })
    expect(activeIds()).not.toContain(a.id)
  })
})

describe('chọn buổi cho ngày', () => {
  const types = () => dayTypesFor(TODAY, store.get().settings, at())

  it('thay kế hoạch chưa tập, giữ bài đã có set', () => {
    replaceAll({
      ...blankData(),
      days: { [TODAY]: day(TODAY, { lifts: [log(a.id)], plan: [plan(a.id), plan(b.id)] }) },
    })
    chooseWorkout(TODAY, 'gym', [plan(a.id), plan(gym[2].id)])
    expect(at().plan?.map((p) => p.exerciseId)).toEqual([a.id, gym[2].id])
    expect(types()).toEqual(['lift'])
  })

  it('chạy rồi tập calisthenic là ngày Turbo, theo thứ tự nào cũng vậy', () => {
    replaceAll({ ...blankData(), days: { [TODAY]: day(TODAY, { run }) } })
    chooseWorkout(TODAY, 'calisthenic', [plan(cal[0].id)])
    expect(at().turbo).toBe(true)
    expect(types()).toEqual(['run'])

    replaceAll({ ...blankData(), days: { [TODAY]: day(TODAY, { lifts: [log(cal[0].id)] }) } })
    chooseRun(TODAY)
    expect(at().turbo).toBe(true)
  })

  it('chạy rồi tập gym thì giữ cả hai nhãn, không Turbo', () => {
    replaceAll({ ...blankData(), days: { [TODAY]: day(TODAY, { run }) } })
    chooseWorkout(TODAY, 'gym', [plan(a.id)])
    expect(at().turbo).toBeUndefined()
    expect(types()).toEqual(['run', 'lift'])
    chooseRun(TODAY)
    expect(types()).toEqual(['run'])
  })

  it('tập thêm vào buổi đã chốt thì mở chốt', () => {
    replaceAll({
      ...blankData(),
      days: { [TODAY]: day(TODAY, { lifts: [log(a.id)], liftDone: ['gym'] }) },
    })
    chooseWorkout(TODAY, 'gym', [plan(b.id)])
    expect(at().liftDone).toBeUndefined()
  })

  it('nghỉ thì bỏ kế hoạch', () => {
    chooseWorkout(TODAY, 'gym', [plan(a.id)])
    chooseRest(TODAY)
    expect(at().plan).toBeUndefined()
    expect(types()).toEqual(['rest'])
  })
})

describe('dữ liệu bản cũ', () => {
  it('backup và bản Supabase chưa có mục tiêu tuần thì lấy mặc định', () => {
    const old = JSON.stringify({ days: {}, settings: { weightKg: 70, runDayWeekdays: [1] } })
    importJSON(old)
    expect(store.get().settings).toEqual({ weightKg: 70, runDayWeekdays: [1], weeklyGoal: 6 })
    store.applyRemote((d) => ({ ...d, settings: { weightKg: 71, runDayWeekdays: [] } as never }))
    expect(store.get().settings).toEqual({ weightKg: 71, runDayWeekdays: [], weeklyGoal: 6 })
  })
})
