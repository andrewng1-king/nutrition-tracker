import { parseDateKey } from './dates'
import { dayTypesFor } from './dayTypes'
import { n, shiftDate, shortDate, weekday } from './format'
import {
  asLogged,
  compareWithPrevious,
  e1rm,
  isBodyweight,
  isSessionLocked,
  lastSetsFor,
  liftDates,
  recentSessions,
  summarize,
  topSet,
  usableItems,
} from './lift'
import { LIFT_GROUPS, LIFT_GROUP_LABELS, sessionGroups } from './muscles'
import { mondayOf } from './volume'
import type {
  AppData,
  DayLog,
  Exercise,
  LiftEntry,
  LiftGroup,
  LiftMode,
  LiftSet,
  PlanItem,
  RunLog,
  WorkoutTemplate,
} from './types'

type ExMap = Map<string, Exercise>

/** Số ngày từ `from` tới `to`. Làm tròn vì ngày đổi giờ mùa hè chỉ dài 23 tiếng. */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86_400_000)
}

const hasRun = (day?: DayLog) => (day?.run?.distanceKm ?? 0) > 0

/** Ngày có tập: có set tạ / calisthenic, có chạy, hoặc có đi bộ dốc. */
export function isTrained(day?: DayLog): boolean {
  return (day?.lifts?.length ?? 0) > 0 || hasRun(day) || (day?.walk?.minutes ?? 0) > 0
}

// ---------------- tuần này ----------------

export interface WeekDay {
  date: string
  label: string
  done: boolean
}

/** Bảy ngày T2 → CN của tuần chứa `date`. */
export function weekOf(data: AppData, date: string): WeekDay[] {
  const monday = mondayOf(date)
  return Array.from({ length: 7 }, (_, i) => {
    const d = shiftDate(monday, i)
    return { date: d, label: weekday(d), done: isTrained(data.days[d]) }
  })
}

/** Tổng tạ gym và km chạy của tuần chứa `date`. */
export function weekTotals(data: AppData, date: string, exById: ExMap): { kg: number; km: number } {
  return weekOf(data, date).reduce(
    (sum, { date: d }) => {
      const day = data.days[d]
      const gym = (day?.lifts ?? []).filter((e) => exById.get(e.exerciseId)?.mode === 'gym')
      return {
        kg: sum.kg + summarize(gym, exById, data.settings.weightKg).volume,
        km: sum.km + (day?.run?.distanceKm ?? 0),
      }
    },
    { kg: 0, km: 0 },
  )
}

/** Câu nhắc ở ngày nghỉ: tuần này còn thiếu bao nhiêu buổi, còn mấy ngày. */
export function weekLeft(data: AppData, date: string): string {
  const week = weekOf(data, date)
  const done = week.filter((d) => d.done).length
  const missing = data.settings.weeklyGoal - done
  if (missing <= 0) return 'Đủ mục tiêu tuần này rồi.'
  const ahead = week.filter((d) => d.date > date)
  if (ahead.length === 0) return `Tuần này dừng ở ${done} buổi.`
  const run = ahead.find((d) => data.settings.runDayWeekdays.includes(parseDateKey(d.date).getDay()))
  if (missing === 1 && run) {
    return `Còn một buổi: chạy bộ ${
      run.date === shiftDate(date, 1) ? 'ngày mai' : longWeekday(run.date)
    }.`
  }
  return `Còn ${missing} buổi, tuần còn ${ahead.length} ngày.`
}

const LONG = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy']
const longWeekday = (key: string) => LONG[parseDateKey(key).getDay()]

/** "Thứ Sáu, 1 tháng 1" */
export function fullDate(key: string): string {
  const d = parseDateKey(key)
  const day = LONG[d.getDay()]
  return `${day[0].toUpperCase()}${day.slice(1)}, ${d.getDate()} tháng ${d.getMonth() + 1}`
}

// ---------------- nghỉ bao lâu rồi ----------------

/** Số ngày từ lần cuối tập từng nhóm cơ, tính tới `date` (không kể chính ngày đó). */
export function daysSinceGroup(
  data: AppData,
  date: string,
  exById: ExMap,
): Partial<Record<LiftGroup, number>> {
  const out: Partial<Record<LiftGroup, number>> = {}
  const dates = liftDates(data)
  for (let i = dates.length - 1; i >= 0; i--) {
    if (dates[i] >= date) continue
    for (const e of data.days[dates[i]]?.lifts ?? []) {
      const g = exById.get(e.exerciseId)?.group
      if (g && out[g] === undefined) out[g] = daysBetween(dates[i], date)
    }
    if (LIFT_GROUPS.every((g) => out[g] !== undefined)) break
  }
  return out
}

/** Nhóm phải chiếm từng này số set thì mới tính là nhóm chính của buổi. */
const MAIN_GROUP_SHARE = 0.25

/**
 * Buổi này đã được nghỉ mấy ngày: lấy nhóm chính mới tập gần đây nhất. Nhóm phụ chỉ
 * chen một bài (bụng, cẳng tay) thì bỏ qua, không thì buổi nào cũng "vừa tập hôm qua".
 * `null` = chưa tập nhóm nào trong buổi này bao giờ.
 */
export function restDays(
  items: WorkoutTemplate['items'],
  since: Partial<Record<LiftGroup, number>>,
  exById: ExMap,
): number | null {
  const sets = new Map<LiftGroup, number>()
  let total = 0
  for (const i of items) {
    const g = exById.get(i.exerciseId)?.group
    if (!g) continue
    sets.set(g, (sets.get(g) ?? 0) + i.sets)
    total += i.sets
  }
  const days = [...sets]
    .filter(([, count]) => count >= total * MAIN_GROUP_SHARE)
    .flatMap(([g]) => since[g] ?? [])
  return days.length > 0 ? Math.min(...days) : null
}

// ---------------- hôm nay tập buổi nào ----------------

export interface Workout {
  key: string
  name: string
  mode: LiftMode
  items: WorkoutTemplate['items']
  /** số ngày các nhóm cơ của buổi đã nghỉ, `null` = chưa tập bao giờ */
  rest: number | null
}

export interface WorkoutOptions {
  /** buổi mẫu đã lưu; chưa có mẫu nào thì lấy các buổi gần đây */
  from: 'template' | 'recent'
  list: Workout[]
}

/** "Lưng & tay trước", ba nhóm thành "Lưng, vai & tay trước". Buổi trống ra "". */
export function workoutTitle(groups: LiftGroup[]): string {
  const names = groups.map((g, i) => {
    const label = LIFT_GROUP_LABELS[g]
    return i === 0 ? label : label.toLowerCase()
  })
  if (names.length <= 1) return names[0] ?? ''
  if (names.length > 3) return `${names[0]}, ${names[1]} & ${names.length - 2} nhóm khác`
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

const asItems = (entries: LiftEntry[]) =>
  entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length }))

const asEntries = (items: WorkoutTemplate['items']) =>
  items.map((i) => ({ exerciseId: i.exerciseId, sets: Array(Math.max(1, i.sets)) }))

/** Buổi gần đây lấy làm gợi ý: xem từng này buổi, bỏ các buổi trùng nhóm cơ. */
const RECENT_SCAN = 12
const RECENT_LIMIT = 4

/** Các buổi có thể tập, nghỉ lâu nhất lên trước. Bài đã xoá khỏi app thì bỏ ra. */
export function workoutOptions(data: AppData, date: string, exById: ExMap): WorkoutOptions {
  const since = daysSinceGroup(data, date, exById)
  const sorted = (list: Workout[]) =>
    list
      .filter((w) => w.items.length > 0)
      .sort((a, b) => (b.rest ?? Infinity) - (a.rest ?? Infinity) || 0)

  const templates = sorted(
    (data.workoutTemplates ?? []).map((t) => {
      const items = usableItems(t.items, exById)
      return {
        key: t.id,
        name: t.name,
        mode: t.mode,
        items,
        rest: restDays(items, since, exById),
      }
    }),
  )
  if (templates.length > 0) return { from: 'template', list: templates }

  const recent = (['gym', 'calisthenic'] as const).flatMap((mode) => {
    const seen = new Set<string>()
    return recentSessions(data, mode, date, exById, RECENT_SCAN)
      .flatMap((s) => {
        const items = usableItems(asItems(s.entries), exById)
        const groups = sessionGroups(asEntries(items), exById)
        const key = [...groups].sort().join()
        if (seen.has(key)) return []
        seen.add(key)
        return {
          key: `${mode}-${s.date}`,
          name: workoutTitle(groups),
          mode,
          items,
          rest: restDays(items, since, exById),
        }
      })
      .slice(0, RECENT_LIMIT)
  })
  return { from: 'recent', list: sorted(recent) }
}

/** Buổi đề xuất: nghỉ lâu nhất trong đúng chế độ. */
export function suggestWorkout(options: WorkoutOptions, mode: LiftMode): Workout | undefined {
  return options.list.find((w) => w.mode === mode)
}

/** Giống nhau từng này số bài thì coi là cùng một buổi mẫu. */
const SAME_WORKOUT = 0.6

/** Tên buổi: buổi mẫu có bài trùng nhiều nhất, không có thì gọi theo nhóm cơ. */
export function workoutName(
  data: AppData,
  mode: LiftMode,
  entries: { exerciseId: string; sets: unknown[] }[],
  exById: ExMap,
): string {
  const ids = new Set(entries.map((e) => e.exerciseId))
  let best: { name: string; score: number } | undefined
  for (const t of data.workoutTemplates ?? []) {
    if (t.mode !== mode) continue
    const theirs = new Set(t.items.map((i) => i.exerciseId))
    const shared = [...ids].filter((id) => theirs.has(id)).length
    const score = shared / new Set([...ids, ...theirs]).size
    if (score >= SAME_WORKOUT && score > (best?.score ?? 0)) best = { name: t.name, score }
  }
  return (
    best?.name ||
    workoutTitle(sessionGroups(entries, exById)) ||
    (mode === 'gym' ? 'Buổi gym' : 'Calisthenic')
  )
}

// ---------------- ngày này đang ở trạng thái nào ----------------

export type Act = 'run' | LiftMode
export type ActState = 'todo' | 'active' | 'done'

export interface DayPlan {
  /** thứ hiện to trên bảng; `open` = hôm nay chưa chọn gì, `rest` = ngày nghỉ */
  main: { act: Act; state: ActState } | 'open' | 'rest'
  /** các phần khác của cùng ngày, hiện thành một dòng nhỏ */
  others: { act: Act; state: ActState }[]
}

/**
 * Ngày này phải làm gì và đã xong tới đâu. Việc đang dở lên trước, rồi tới việc chưa
 * làm, cuối cùng là việc đã xong — mở app ra luôn thấy thứ cần làm tiếp.
 */
export function dayPlan(data: AppData, date: string, exById: ExMap, today: string): DayPlan {
  const day = data.days[date]
  const past = date < today
  const types = dayTypesFor(date, data.settings, day)
  const turbo = types.includes('run') && Boolean(day?.turbo)
  // Ngày chạy chỉ do lịch tuần đặt ra thì nhường chỗ cho buổi người dùng đã thực sự tập.
  const choseRun = turbo || (day?.dayTypes ? day.dayTypes.includes('run') : day?.isRunDay === true)

  const lifts: { act: Act; state: ActState }[] = (['gym', 'calisthenic'] as const).flatMap(
    (mode) => {
      const inMode = (e: { exerciseId: string }) => exById.get(e.exerciseId)?.mode === mode
      if ((day?.lifts ?? []).some(inMode)) {
        const locked = isSessionLocked(day, mode, exById, today)
        return { act: mode, state: locked ? ('done' as const) : ('active' as const) }
      }
      const planned = (day?.plan ?? []).some(
        (p) => inMode(p) && !exById.get(p.exerciseId)?.deleted,
      )
      const wanted = mode === 'calisthenic' && turbo
      return !past && (planned || wanted) ? { act: mode, state: 'todo' as const } : []
    },
  )
  if (lifts.length === 0 && types.includes('lift') && !past) {
    lifts.push({ act: 'gym', state: 'todo' })
  }

  const acts: { act: Act; state: ActState; weak?: boolean }[] = [...lifts]
  if (hasRun(day)) acts.push({ act: 'run', state: 'done' })
  else if (types.includes('run') && (choseRun || !past || lifts.length === 0)) {
    acts.unshift({ act: 'run', state: 'todo', weak: !choseRun })
  }

  const main =
    acts.find((a) => a.state === 'active') ??
    acts.find((a) => a.state === 'todo' && !a.weak) ??
    acts.find((a) => a.state === 'done') ??
    acts[0]
  if (!main) return { main: types.includes('rest') || past ? 'rest' : 'open', others: [] }
  return {
    main: { act: main.act, state: main.state },
    others: acts.filter((a) => a !== main).map(({ act, state }) => ({ act, state })),
  }
}

// ---------------- bảng lần trước / lần này ----------------

export type Verdict = 'up' | 'same' | 'down' | 'new'

export interface Row {
  ex: Exercise
  sets: number
  /** set nặng nhất lần trước */
  last?: LiftSet
  /** đã tập: set nặng nhất lần này; chưa tập: mục tiêu. Chưa có số nào thì trống */
  now?: LiftSet
  logged: boolean
  /** chỉ có khi đã tập */
  verdict?: Verdict
}

/** Lệch dưới mức này coi như bằng — sai số làm tròn của công thức 1RM. */
const SAME = 0.01

function verdictOf(now: number, last: number | undefined): Verdict {
  if (last === undefined) return 'new'
  const diff = now - last
  return diff > SAME ? 'up' : diff < -SAME ? 'down' : 'same'
}

/** Mỗi bài một dòng: theo thứ tự kế hoạch, bài tập thêm ngoài kế hoạch nối vào sau. */
export function workoutRows(
  data: AppData,
  date: string,
  plan: PlanItem[],
  lifts: LiftEntry[],
  exById: ExMap,
): Row[] {
  const bodyKg = data.settings.weightKg
  const ids = [...new Set([...plan, ...lifts].map((e) => e.exerciseId))]
  return ids.flatMap((id) => {
    const ex = exById.get(id)
    if (!ex) return []
    const entry = lifts.find((e) => e.exerciseId === id)
    const planned = plan.find((p) => p.exerciseId === id)
    if (!entry && ex.deleted) return []
    const before = lastSetsFor(data, id, date)
    const last = before && topSet(before)
    const now = topSet(entry ?? planned!)
    return {
      ex,
      sets: (entry ?? planned!).sets.length,
      last,
      now: now && now.reps > 0 ? now : undefined,
      logged: entry !== undefined,
      verdict:
        entry && now
          ? verdictOf(
              e1rm(asLogged(ex, entry), now, bodyKg),
              last && e1rm(asLogged(ex, before), last, bodyKg),
            )
          : undefined,
    }
  })
}

export interface Beat {
  date: string
  /** tổng tạ buổi đó, chỉ tính các nhóm cơ cả hai buổi cùng có */
  volume: number
  /** buổi này trừ buổi đó, cùng các nhóm cơ trên */
  diff: number
  pct: number
  /** tên các nhóm đem so khi hai buổi không tập y hệt nhóm cơ; giống hết thì "" */
  part: string
}

/**
 * Buổi để vượt qua: buổi gần nhất tập cùng nhóm cơ. Dùng chung phép so với màn tổng
 * kết buổi tập để hai nơi không bao giờ ra hai con số khác nhau.
 *
 * Buổi đang dở: `entries` là cả buổi định tập (để tìm đúng đối thủ), `soFar` là phần
 * đã tập — không thì mới xong bài lưng đầu tiên đã đem so với một buổi khác.
 */
export function sessionToBeat(
  data: AppData,
  mode: LiftMode,
  date: string,
  entries: LiftEntry[],
  exById: ExMap,
  soFar: LiftEntry[] = entries,
): Beat | undefined {
  const bodyKg = data.settings.weightKg
  const cmp = compareWithPrevious(data, mode, date, entries, exById, bodyKg)
  if (!cmp) return undefined
  const theirs = (data.days[cmp.date]?.lifts ?? []).filter(
    (e) => exById.get(e.exerciseId)?.mode === mode,
  )
  const same = [entries, theirs].every(
    (list) => sessionGroups(list, exById).length === cmp.groups.length,
  )
  const counted = soFar.filter((e) => {
    const g = exById.get(e.exerciseId)?.group
    return g !== undefined && cmp.groups.includes(g)
  })
  const diff = summarize(counted, exById, bodyKg).volume - cmp.volume
  return {
    date: cmp.date,
    volume: cmp.volume,
    diff,
    pct: (diff / cmp.volume) * 100,
    part: same ? '' : workoutTitle(cmp.groups).toLowerCase(),
  }
}

/** Kế hoạch chưa tập nhìn như một buổi đã tập, để so được với buổi cũ. */
export const planAsEntries = (plan: PlanItem[]): LiftEntry[] =>
  plan.map((p) => ({ id: p.exerciseId, exerciseId: p.exerciseId, sets: p.sets, ts: 0 }))

// ---------------- chạy ----------------

export interface PastRun {
  date: string
  run: RunLog
}

/** Các buổi chạy tới hết ngày `upTo`, mới nhất trước. */
export function recentRuns(data: AppData, upTo: string, limit: number): PastRun[] {
  return Object.keys(data.days)
    .filter((d) => d <= upTo && hasRun(data.days[d]))
    .sort()
    .reverse()
    .slice(0, limit)
    .map((date) => ({ date, run: data.days[date].run! }))
}

// ---------------- chữ trên bảng điểm ----------------

const kg = (v: number) => n(Math.round(v))

/** "45 × 11" · tay không: "11 rep" · đeo tạ: "+8 × 11" */
export function shortLoad(ex: Exercise, s: LiftSet): string {
  if (!isBodyweight(ex)) return `${n(s.kg, 2)} × ${s.reps}`
  return s.kg > 0 ? `+${n(s.kg, 2)} × ${s.reps}` : `${s.reps} rep`
}

/** Câu dưới con số to: còn bao nhiêu kg nữa thì bằng buổi trước. */
export function beatNote(
  beat: Beat | undefined,
  mode: LiftMode,
  past: boolean,
  state: ActState,
): string {
  if (!beat) {
    return state === 'done'
      ? 'Buổi đầu tiên với nhóm cơ này, lấy làm mốc.'
      : 'Chưa có buổi cùng nhóm cơ để so. Hôm nay đặt mốc.'
  }
  const on = `buổi ${shortDate(beat.date)}`
  const part = beat.part ? ` phần ${beat.part}` : ''
  if (state === 'todo') {
    const total = mode === 'gym' ? 'Tổng tạ' : 'Tổng khối lượng'
    return `${total}${part} ${on}.${past ? '' : ' Hôm nay vượt qua nó.'}`
  }
  const diff = Math.round(Math.abs(beat.diff))
  if (diff === 0) return `Bằng đúng ${on}.`
  if (state === 'active') {
    return beat.diff < 0
      ? `Còn ${kg(diff)} kg${part} nữa là bằng ${on}.`
      : `Đã hơn ${on} được ${kg(diff)} kg${part}.`
  }
  const pct = Math.round(Math.abs(beat.pct))
  return `${beat.diff > 0 ? 'Hơn' : 'Kém'} ${kg(diff)} kg${part} so với ${on}${
    pct > 0 ? `, tức ${pct}%` : ''
  }.`
}
