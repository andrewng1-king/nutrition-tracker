import { dateKey, parseDateKey } from './dates'
import { DEFAULT_SETTINGS } from './dayTypes'
import type { AppData, DayLog, LiftSet, Settings } from './types'

export const DATA_VERSION = 5

export function emptyData(): AppData {
  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    customExercises: [],
    days: {},
    workoutTemplates: [],
    restSec: {},
    // dữ liệu ăn uống bản cũ, xem `LegacyFoodData`
    customFoods: [],
    templates: [],
    lastAmounts: {},
    lastCosts: {},
    recent: {},
  }
}

// ---------------- kiểm tra hình dạng ----------------

type Obj = Record<string, unknown>

function fail(path: string): never {
  throw new Error(`dữ liệu không hợp lệ ở ${path}`)
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const obj = (v: unknown, path: string): Obj => (isObj(v) ? v : fail(path))
const list = (v: unknown, path: string): unknown[] => (Array.isArray(v) ? v : fail(path))
const text = (v: unknown, path: string) => (typeof v === 'string' && v !== '' ? v : fail(path))

const isPositive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0

/** Số hỏng (NaN lưu xuống thành null, số âm) đọc là 0 — cả app coi 0 là "chưa nhập". */
const amount = (v: unknown): number => (isPositive(v) ? v : 0)

/** Chỉ tạo object mới khi thật sự có gì đổi — so tham chiếu vẫn biết ngày nào y nguyên. */
function patch<T extends object>(o: T, fixes: Partial<T>): T {
  const same = (Object.keys(fixes) as (keyof T)[]).every((k) => o[k] === fixes[k])
  return same ? o : { ...o, ...fixes }
}

function mapSame<T>(items: unknown[], fn: (v: unknown, i: number) => T): T[] {
  const out = items.map(fn)
  return out.every((v, i) => v === items[i]) ? (items as T[]) : out
}

/** Trường không bắt buộc: thiếu hoặc null thì coi như không có. */
const optional = <T>(v: unknown, read: (v: unknown) => T): T | undefined =>
  v === undefined || v === null ? undefined : read(v)

function readSets(v: unknown, path: string): LiftSet[] {
  return mapSame(list(v, path), (s, i) => {
    const set = obj(s, `${path}[${i}]`) as unknown as LiftSet
    return patch(set, {
      kg: amount(set.kg),
      reps: amount(set.reps),
      drops: optional(set.drops, (d) => readSets(d, `${path}[${i}].drops`)),
    })
  })
}

/** Một bài trong log hoặc trong kế hoạch: cùng có `exerciseId` và `sets`. */
function readLifts<T extends { exerciseId: string; sets: LiftSet[] }>(v: unknown, path: string): T[] {
  return mapSame(list(v, path), (e, i) => {
    const at = `${path}[${i}]`
    const entry = obj(e, at) as unknown as T
    text(entry.exerciseId, `${at}.exerciseId`)
    return patch(entry, { sets: readSets(entry.sets, `${at}.sets`) } as Partial<T>)
  })
}

/** Ghi chú: chỉ giữ chữ. Lạc vào thứ khác mà đem vẽ ra là sập màn hình. */
function readNotes(v: unknown, path: string): Record<string, string> {
  const notes = obj(v, path)
  const entries = Object.entries(notes)
  const good = entries.filter(([, t]) => typeof t === 'string')
  return (good.length === entries.length ? notes : Object.fromEntries(good)) as Record<string, string>
}

function readDay(v: unknown, date: string): DayLog {
  const path = `ngày ${date}`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(parseDateKey(date)) !== date) fail(path)
  const day = obj(v, path) as unknown as DayLog
  return patch(day, {
    date,
    entries: optional(day.entries, (e) => list(e, `${path}, entries`)) ?? [],
    lifts: optional(day.lifts, (l) => readLifts(l, `${path}, lifts`)),
    plan: optional(day.plan, (p) => readLifts(p, `${path}, plan`)),
    dayTypes: optional(day.dayTypes, (t) => list(t, `${path}, dayTypes`) as DayLog['dayTypes']),
    liftDone: optional(day.liftDone, (t) => list(t, `${path}, liftDone`) as DayLog['liftDone']),
    run: optional(day.run, (r) => {
      const run = obj(r, `${path}, run`) as unknown as NonNullable<DayLog['run']>
      return patch(run, {
        distanceKm: amount(run.distanceKm),
        durationSec: amount(run.durationSec),
      })
    }),
    walk: optional(day.walk, (w) => {
      const walk = obj(w, `${path}, walk`) as unknown as NonNullable<DayLog['walk']>
      return patch(walk, {
        minutes: amount(walk.minutes),
        speedKmh: amount(walk.speedKmh),
        inclinePct: amount(walk.inclinePct),
        burnKcal: amount(walk.burnKcal),
      })
    }),
    liftNotes: optional(day.liftNotes, (x) => readNotes(x, `${path}, liftNotes`)),
    exNotes: optional(day.exNotes, (x) => readNotes(x, `${path}, exNotes`)),
    weightKg: isPositive(day.weightKg) ? day.weightKg : undefined,
    waistCm: isPositive(day.waistCm) ? day.waistCm : undefined,
  })
}

/** Cân nặng đo gần nhất tính tới hết ngày `upTo`. */
export function measuredWeight(days: AppData['days'], upTo = '9999-12-31'): number | undefined {
  const date = Object.keys(days)
    .filter((d) => d <= upTo && isPositive(days[d].weightKg))
    .sort()
    .at(-1)
  return date === undefined ? undefined : days[date].weightKg
}

function readSettings(v: unknown, days: AppData['days']): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(optional(v, (x) => obj(x, 'settings')) as Partial<Settings>) }
  return patch(s, {
    weightKg: isPositive(s.weightKg)
      ? s.weightKg
      : (measuredWeight(days) ?? DEFAULT_SETTINGS.weightKg),
    weeklyGoal: isPositive(s.weeklyGoal) ? s.weeklyGoal : DEFAULT_SETTINGS.weeklyGoal,
    runDayWeekdays: Array.isArray(s.runDayWeekdays)
      ? s.runDayWeekdays
      : DEFAULT_SETTINGS.runDayWeekdays,
  })
}

/**
 * Cửa vào chung cho dữ liệu từ máy này, file backup và Supabase — cả ba đều có thể do
 * bản app cũ ghi.
 *
 * Sai hình dạng (thứ làm app sập khi đọc) thì ném lỗi, không nhận nửa vời. Còn số lẻ tẻ
 * bị hỏng hay cài đặt thiếu thì sửa tại chỗ: một ô cân nặng từng lỡ lưu là 0 không đáng
 * để cả lịch sử tập bị coi là không đọc được.
 */
export function readAppData(value: unknown): AppData {
  const o = obj(value, 'gốc') as Partial<AppData>
  const empty = emptyData()
  const rawDays = optional(o.days, (d) => obj(d, 'days')) ?? {}
  const days = Object.fromEntries(
    Object.entries(rawDays).map(([date, day]) => [date, readDay(day, date)]),
  )
  const lists = (key: 'customFoods' | 'templates') =>
    (optional(o[key], (v) => list(v, key)) as { id: string }[] | undefined) ?? empty[key]
  const numbers = (key: 'lastAmounts' | 'lastCosts' | 'recent' | 'restSec') =>
    (optional(o[key], (v) => obj(v, key)) as Record<string, number> | undefined) ?? empty[key]
  return {
    ...empty,
    ...o,
    version: DATA_VERSION,
    days,
    settings: readSettings(o.settings, days),
    customExercises:
      optional(o.customExercises, (v) => {
        list(v, 'customExercises').forEach((e, i) => {
          const ex = obj(e, `customExercises[${i}]`)
          text(ex.id, `customExercises[${i}].id`)
          text(ex.name, `customExercises[${i}].name`)
        })
        return v as AppData['customExercises']
      }) ?? empty.customExercises,
    workoutTemplates:
      optional(o.workoutTemplates, (v) => {
        list(v, 'workoutTemplates').forEach((t, i) => {
          const at = `workoutTemplates[${i}]`
          const tpl = obj(t, at)
          text(tpl.id, `${at}.id`)
          list(tpl.items, `${at}.items`).forEach((it, j) =>
            text(obj(it, `${at}.items[${j}]`).exerciseId, `${at}.items[${j}]`),
          )
        })
        return v as AppData['workoutTemplates']
      }) ?? empty.workoutTemplates,
    restSec: numbers('restSec'),
    customFoods: lists('customFoods'),
    templates: lists('templates'),
    lastAmounts: numbers('lastAmounts'),
    lastCosts: numbers('lastCosts'),
    recent: numbers('recent'),
  }
}
