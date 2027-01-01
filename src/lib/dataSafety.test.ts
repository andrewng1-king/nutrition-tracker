// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED_EXERCISES } from '../data/exercises'
import { shiftDate } from './format'
import { dateKey } from './dates'
import { bestE1rm, exerciseHistory, summarize } from './lift'
import { persist, problemStore, retryWrites, setUnreadable } from './persistence'
import { emptyData, readAppData } from './readData'
import {
  DATA_KEY,
  exerciseMap,
  exportJSON,
  importJSON,
  replaceAll,
  resetAll,
  resetExercise,
  saveExercise,
  setLiftEntry,
  setSettings,
  store,
} from './storage'
import type { AppData, DayLog, LiftEntry } from './types'

const today = dateKey()
const past = shiftDate(today, -7)
const older = shiftDate(today, -30)
const db = SEED_EXERCISES.find((e) => e.gear === 'db' && e.perSide)!
const pull = SEED_EXERCISES.find((e) => e.gear === 'body')!

const log = (id: string, kg = 20): LiftEntry => ({ id, exerciseId: id, ts: 0, sets: [{ kg, reps: 10 }] })
const withDays = (...days: DayLog[]): AppData => ({
  ...emptyData(),
  days: Object.fromEntries(days.map((d) => [d.date, d])),
})
const day = (date: string, patch: Partial<DayLog> = {}): DayLog => ({ date, entries: [], ...patch })
const volume = (date: string) =>
  summarize(store.get().days[date].lifts!, exerciseMap(), store.get().settings.weightKg).volume
const disk = () => JSON.parse(localStorage.getItem(DATA_KEY)!) as AppData
const fullDisk = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota')
  })

beforeEach(() => {
  localStorage.clear()
  resetAll()
})
afterEach(() => {
  vi.restoreAllMocks()
  retryWrites()
})

describe('tổng tạ của buổi cũ đứng yên', () => {
  it('đổi cách tính của bài chỉ đổi từ hôm nay', () => {
    replaceAll(withDays(day(past, { lifts: [log(db.id)] }), day(today, { lifts: [log(db.id)] })))
    const [oldTotal, before] = [volume(past), store.get().days]
    saveExercise({ ...db, perSide: undefined })
    expect(volume(past)).toBe(oldTotal)
    expect(volume(today)).toBe(oldTotal / 2)
    expect(exerciseHistory(store.get(), exerciseMap().get(db.id)!).map((p) => p.volume)).toEqual([
      oldTotal,
      oldTotal / 2,
    ])
    // chỉ ngày bị chạm mới phải đồng bộ
    expect(store.get().days[past]).not.toBe(before[past])
    expect(store.get().days[today]).toBe(before[today])
  })

  it('đổi lần nữa hay khôi phục gốc vẫn giữ cách tính lúc tập', () => {
    replaceAll(withDays(day(past, { lifts: [log(db.id)] })))
    const total = volume(past)
    saveExercise({ ...db, perSide: undefined })
    saveExercise({ ...db, perSide: undefined, unilateral: true })
    expect(volume(past)).toBe(total)
    resetExercise(db.id)
    expect(volume(past)).toBe(total)
  })

  it('đổi tên hay nấc tạ không ghi gì vào buổi cũ', () => {
    replaceAll(withDays(day(past, { lifts: [log(db.id)] })))
    const { days } = store.get()
    saveExercise({ ...db, name: 'Tên mới', kgStep: 1 })
    expect(store.get().days).toBe(days)
  })

  it('cân lại không đổi volume thể trọng của buổi trước, kể cả buổi log từ bản cũ', () => {
    replaceAll(withDays(day(past, { lifts: [log(pull.id, 0)] }), day(older, { lifts: [log(db.id)] })))
    const total = volume(past)
    const untouched = store.get().days[older]
    setSettings({ weightKg: 70 })
    setSettings({ weightKg: 75 })
    expect(volume(past)).toBe(total)
    expect(store.get().days[older]).toBe(untouched)
  })

  it('buổi hôm nay theo cân nặng mới nhất của hôm nay', () => {
    setLiftEntry(today, pull.id, [{ kg: 0, reps: 10 }])
    const before = volume(today)
    setSettings({ weightKg: 66 })
    expect(volume(today)).toBeCloseTo((before * 66) / 60)
  })

  it('ghi bù buổi cũ lấy số đo gần ngày đó', () => {
    replaceAll(withDays(day(older, { weightKg: 55 })))
    setLiftEntry(past, pull.id, [{ kg: 0, reps: 10 }])
    expect(store.get().days[past].lifts![0].bodyKg).toBe(55)
  })

  it('tăng cân mà hít vẫn từng ấy cái thì không phải kỷ lục', () => {
    const light = { ...log(pull.id, 0), bodyKg: 60 }
    const heavy = { ...log(pull.id, 0), bodyKg: 65 }
    expect(bestE1rm(pull, heavy, 65)).toBe(bestE1rm(pull, light, 65))
  })
})

describe('đọc dữ liệu', () => {
  it('số lẻ tẻ bị hỏng thì sửa, không bỏ cả lịch sử', () => {
    const d = readAppData({
      version: 4,
      settings: { weightKg: 0, proteinPerKg: 2 },
      days: {
        [past]: { date: past, weightKg: 62, lifts: [{ id: 'x', exerciseId: 'x', ts: 1, sets: [{ kg: null, reps: 8 }] }] },
        [today]: { date: today, entries: [{ foodId: 'com' }], weightKg: 0 },
      },
    })
    expect(d.settings).toMatchObject({ weightKg: 62, weeklyGoal: 6, runDayWeekdays: [2, 0], proteinPerKg: 2 })
    expect(d.days[past].lifts![0].sets).toEqual([{ kg: 0, reps: 8 }])
    expect(d.days[past].entries).toEqual([])
    expect(d.days[today].weightKg).toBeUndefined()
    expect(d.days[today].entries).toEqual([{ foodId: 'com' }])
  })

  it('ngày lành lặn giữ nguyên tham chiếu', () => {
    const d = withDays(day(past, { lifts: [log(db.id)], plan: [{ exerciseId: db.id, sets: [] }] }))
    expect(readAppData(d).days[past]).toBe(d.days[past])
  })

  it.each([
    ['không phải object', []],
    ['days là mảng', { days: [] }],
    ['ngày không có thật', { days: { '2026-02-30': { date: '2026-02-30', entries: [] } } }],
    ['ngày là chuỗi', { days: { [past]: 'x' } }],
    ['lifts thiếu sets', { days: { [past]: { lifts: [{ exerciseId: 'x' }] } } }],
    ['bài không có tên', { days: {}, customExercises: [{ id: 'x' }] }],
    ['buổi mẫu thiếu bài', { days: {}, workoutTemplates: [{ id: 'x', name: 'x' }] }],
  ])('sai hình dạng thì từ chối: %s', (_name, bad) => {
    expect(() => readAppData(bad)).toThrow(/không hợp lệ/)
  })
})

describe('backup', () => {
  it.each(['{', 'null', '{}', '{"days":{},"version":999}', '{"days":{"x":{}}}'])(
    'file hỏng không thay dữ liệu đang có: %s',
    (raw) => {
      setSettings({ weightKg: 65 })
      const before = exportJSON()
      expect(importJSON(raw).ok).toBe(false)
      expect(exportJSON()).toBe(before)
      expect(disk()).toEqual(store.get())
    },
  )

  it('xuất rồi nạp lại ra đúng dữ liệu cũ', () => {
    replaceAll(withDays(day(past, { lifts: [log(db.id), log(pull.id, 0)], weightKg: 61 })))
    saveExercise({ ...db, perSide: undefined })
    setSettings({ weightKg: 64 })
    const [backup, before] = [exportJSON(), store.get()]
    resetAll()
    expect(importJSON(backup)).toEqual({ ok: true })
    expect(store.get()).toEqual(before)
  })

  it('máy không đủ chỗ thì báo lỗi và giữ dữ liệu đang có', () => {
    const before = exportJSON()
    const spy = fullDisk()
    expect(importJSON(JSON.stringify(withDays(day(past)))).ok).toBe(false)
    spy.mockRestore()
    expect(exportJSON()).toBe(before)
    expect(problemStore.get()).toBeNull()
  })
})

describe('lưu hỏng thì phải biết', () => {
  it('báo khi không ghi được, thử lại thì ghi bản mới nhất', () => {
    const spy = fullDisk()
    setSettings({ weightKg: 70 })
    setSettings({ weightKg: 71 })
    expect(problemStore.get()).toBe('write')
    retryWrites()
    expect(problemStore.get()).toBe('write')
    spy.mockRestore()
    retryWrites()
    expect(problemStore.get()).toBeNull()
    expect(disk().settings.weightKg).toBe(71)
  })

  it('bản trên máy đọc không ra thì không bị ghi đè, tải về đúng bản gốc', () => {
    localStorage.setItem(DATA_KEY, '{"days": hỏng')
    setUnreadable(true)
    setSettings({ weightKg: 70 })
    expect(localStorage.getItem(DATA_KEY)).toBe('{"days": hỏng')
    expect(exportJSON()).toBe('{"days": hỏng')
    expect(importJSON(JSON.stringify(withDays(day(past)))).ok).toBe(true)
    expect(problemStore.get()).toBeNull()
    expect(Object.keys(disk().days)).toEqual([past])
  })

  it('lỗi của khoá này không bị khoá khác ghi được xoá mất', () => {
    const spy = fullDisk()
    persist('a', '1')
    spy.mockRestore()
    persist('b', '1')
    expect(problemStore.get()).toBe('write')
  })
})
