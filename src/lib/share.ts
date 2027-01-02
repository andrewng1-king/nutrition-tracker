import { dateKey, parseDateKey } from './dates'
import { lastNDays } from './format'
import { historyDays, type Act } from './history'
import {
  asLogged,
  bestE1rm,
  e1rm,
  effectiveKg,
  entryReps,
  entryVolume,
  isBodyweight,
  isSessionLocked,
  liftDates,
  sessionPrs,
  summarize,
  topSet,
} from './lift'
import { sessionGroups } from './muscles'
import { formatDuration, formatPace, paceSecPerKm } from './run'
import { recentRuns, sessionToBeat } from './today'
import type { AppData, Exercise, LiftEntry, LiftGroup, LiftMode, LiftSet } from './types'

/*
 * Số liệu cho thẻ chia sẻ. Mọi chữ trên thẻ là tiếng Anh, kể cả dấu phẩy hàng nghìn và
 * ngày tháng; riêng giao diện chỉnh thẻ vẫn tiếng Việt như cả app.
 */

type ExMap = Map<string, Exercise>

/** 7290 -> "7,290", 42.5 -> "42.5" */
export const en = (v: number, digits = 0) =>
  Number(v.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })

const enDate = (key: string, options: Intl.DateTimeFormatOptions) =>
  parseDateKey(key).toLocaleDateString('en-US', options)
/** "Friday, January 1" */
export const longDate = (key: string) =>
  enDate(key, { weekday: 'long', month: 'long', day: 'numeric' })
/** "Jan 1, 2027" */
export const shortDateEn = (key: string) =>
  enDate(key, { month: 'short', day: 'numeric', year: 'numeric' })

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${en(count)} ${count === 1 ? one : many}`

const GROUP_EN: Record<LiftGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulder: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearm: 'Forearms',
  legs: 'Legs',
  abs: 'Abs',
}

/** "Back & biceps". Luôn gọi theo nhóm cơ: tên buổi mẫu là chữ người dùng đặt, thường tiếng Việt. */
export function groupTitle(groups: LiftGroup[], mode: LiftMode): string {
  const names = groups.map((g, i) => (i === 0 ? GROUP_EN[g] : GROUP_EN[g].toLowerCase()))
  if (names.length === 0) return mode === 'gym' ? 'Gym session' : 'Calisthenics'
  if (names.length === 1) return names[0]
  if (names.length > 3) return `${names[0]}, ${names[1]} & ${names.length - 2} more`
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

const GEAR_WORDS = new Set([
  'machine',
  'smith',
  'dumbbell',
  'barbell',
  'cable',
  'dual-cable',
  'seated',
  'horizontal',
  'single-leg',
])

/** Dài hơn thì chữ dựng thành khối quá gầy để đọc. */
const SHORT_NAME = 21

/** Tên đủ ngắn để dựng thành khối chữ: "Machine Low Row — Mid-Lat" -> "Low Row". */
export function shortName(name: string): string {
  const words = name
    .split(/\s+[—–]\s+/)[0]
    .replace(/smith machine/i, 'Smith')
    .split(/\s+/)
  while (words.length > 2) {
    const i = words.findIndex((w) => GEAR_WORDS.has(w.toLowerCase()))
    if (i < 0) break
    words.splice(i, 1)
  }
  while (words.length > 2 && words.join(' ').length > SHORT_NAME) words.pop()
  return words.join(' ')
}

const loadLabel = (ex: Exercise, s: LiftSet) =>
  !isBodyweight(ex)
    ? `${en(s.kg, 2)} × ${s.reps}`
    : s.kg > 0
      ? `+${en(s.kg, 2)} × ${s.reps}`
      : plural(s.reps, 'rep')

/** "4 × 30 kg × 11, both sides" khi set nào cũng như nhau, không thì nêu set nặng nhất. */
function setsDetail(ex: Exercise, sets: LiftSet[], top: LiftSet): string {
  const load = !isBodyweight(ex)
    ? `${en(top.kg, 2)} kg × ${top.reps}`
    : top.kg > 0
      ? `+${en(top.kg, 2)} kg × ${top.reps}`
      : plural(top.reps, 'rep')
  const even = sets.every((s) => s.kg === top.kg && s.reps === top.reps && !s.drops?.length)
  const side = ex.perSide || ex.unilateral ? ', both sides' : ''
  if (sets.length === 1) return `1 set, ${load}${side}`
  return even ? `${sets.length} × ${load}${side}` : `${sets.length} sets, best ${load}${side}`
}

export interface ShareItem {
  name: string
  short: string
  sets: number
  /** "30 × 11" */
  load: string
  detail: string
  /** kg, hoặc số rep với buổi calisthenic */
  value: number
}

/** Một set để in lên đĩa tạ: kỷ lục của buổi, không có thì set mạnh nhất. */
export interface ShareTop {
  name: string
  record: boolean
  /** chữ to phía trên lỗ đĩa và phía dưới */
  big: string
  small: string
  note: string
}

export interface ShareSession {
  kind: 'session'
  date: string
  title: string
  /**
   * Calisthenic đếm bằng rep: số kg của buổi đó gồm cả cân nặng cơ thể, chia ngược lại
   * là ra cân nặng — không phải thứ nên in lên ảnh đem chia sẻ.
   */
  unit: 'kg' | 'reps'
  total: number
  sets: number
  items: ShareItem[]
  /** tải của từng set theo thứ tự tập, để vẽ mã vạch */
  bars: number[]
  /** buổi trước cùng nhóm cơ, chỉ khi buổi này hơn */
  beat?: { total: number; diff: number }
  top?: ShareTop
}

function shareTop(
  data: AppData,
  date: string,
  lifts: LiftEntry[],
  exById: ExMap,
): ShareTop | undefined {
  const bodyKg = data.settings.weightKg
  const prs = sessionPrs(data, date, lifts, exById, bodyKg)
  const pr = prs.reduce<(typeof prs)[number] | undefined>(
    (best, p) => (!best || p.best / p.prior > best.best / best.prior ? p : best),
    undefined,
  )
  const found = lifts.flatMap((e) => {
    const ex = exById.get(e.exerciseId)
    return ex && (!pr || pr.ex.id === ex.id) ? { ex, e, best: bestE1rm(ex, e, bodyKg) } : []
  })
  const pick = found.reduce<(typeof found)[number] | undefined>(
    (best, x) => (!best || x.best > best.best ? x : best),
    undefined,
  )
  if (!pick || pick.best <= 0) return undefined
  const ex = asLogged(pick.ex, pick.e)
  const set = pick.e.sets.reduce((best, s) =>
    e1rm(ex, s, bodyKg) > e1rm(ex, best, bodyKg) ? s : best,
  )
  const name = pick.ex.name.split(/\s+[—–]\s+/)[0]
  if (isBodyweight(ex)) {
    return {
      name,
      record: Boolean(pr),
      big: set.kg > 0 ? `+${en(set.kg, 2)}` : en(set.reps),
      small: set.kg > 0 ? `KG × ${set.reps}` : set.reps === 1 ? 'REP' : 'REPS',
      note: 'Best set of the day',
    }
  }
  return {
    name,
    record: Boolean(pr),
    big: en(set.kg, 2),
    small: `KG × ${set.reps}`,
    note: `Estimated 1RM ${en(pick.best, 1)} kg${ex.perSide ? ', both sides' : ''}`,
  }
}

export function shareSession(
  data: AppData,
  date: string,
  mode: LiftMode,
  exById: ExMap,
): ShareSession | undefined {
  const inMode = (e: LiftEntry) => exById.get(e.exerciseId)?.mode === mode && e.sets.length > 0
  const lifts = (data.days[date]?.lifts ?? []).filter(inMode)
  if (lifts.length === 0) return undefined
  const bodyKg = data.settings.weightKg
  const reps = mode === 'calisthenic'
  const sum = summarize(lifts, exById, bodyKg)

  const beat = sessionToBeat(data, mode, date, lifts, exById)
  let compared: ShareSession['beat']
  // Khác nhóm cơ thì phép so chỉ tính một phần buổi, đặt cạnh tổng cả buổi là sai.
  if (beat && !beat.part) {
    const theirs = (data.days[beat.date]?.lifts ?? []).filter(inMode)
    const before = reps ? theirs.reduce((t, e) => t + entryReps(e), 0) : beat.volume
    const diff = Math.round(reps ? sum.reps : sum.volume) - Math.round(before)
    if (diff > 0) compared = { total: Math.round(before), diff }
  }

  return {
    kind: 'session',
    date,
    title: groupTitle(sessionGroups(lifts, exById), mode),
    unit: reps ? 'reps' : 'kg',
    total: Math.round(reps ? sum.reps : sum.volume),
    sets: sum.sets,
    items: lifts.map((e) => {
      const base = exById.get(e.exerciseId)!
      const ex = asLogged(base, e)
      const top = topSet(e)!
      return {
        name: base.name.replace(/\s+[—–]\s+/, ', '),
        short: shortName(base.name),
        sets: e.sets.length,
        load: loadLabel(ex, top),
        detail: setsDetail(ex, e.sets, top),
        value: reps ? entryReps(e) : Math.round(entryVolume(base, e, bodyKg)),
      }
    }),
    bars: lifts.flatMap((e) => {
      const ex = asLogged(exById.get(e.exerciseId)!, e)
      return e.sets.map((s) => (reps ? s.reps : effectiveKg(ex, s.kg, e.bodyKg ?? bodyKg)))
    }),
    beat: compared,
    top: shareTop(data, date, lifts, exById),
  }
}

export interface ShareRun {
  kind: 'run'
  date: string
  km: string
  /** số vòng sân 400 m, làm tròn */
  laps: number
  /** quãng đường đúng bằng chẵn số vòng */
  exact: boolean
  time?: string
  pace?: string
  climb?: string
}

const LAP_KM = 0.4

export function shareRun(data: AppData, date: string): ShareRun | undefined {
  const run = data.days[date]?.run
  if (!run || run.distanceKm <= 0) return undefined
  const laps = Math.max(1, Math.round(run.distanceKm / LAP_KM))
  const timed = run.durationSec > 0
  return {
    kind: 'run',
    date,
    km: en(run.distanceKm, run.distanceKm < 1 ? 2 : 1),
    laps,
    exact: Math.abs(laps * LAP_KM - run.distanceKm) < 0.01,
    time: timed ? formatDuration(run.durationSec) : undefined,
    pace: timed ? `${formatPace(Math.round(paceSecPerKm(run)))} /km` : undefined,
    climb: run.elevationM ? `${en(run.elevationM)} m` : undefined,
  }
}

export interface ShareMonth {
  kind: 'month'
  /** "2026-12" */
  key: string
  name: string
  /** số ô trống trước ngày 1, tuần bắt đầu từ thứ Hai */
  offset: number
  /** loại tập của từng ngày; ngày chưa tới thì null */
  days: (Act[] | null)[]
  trained: number
  kg: number
  km: number
}

export function shareMonth(
  data: AppData,
  key: string,
  exById: ExMap,
  today = dateKey(),
): ShareMonth | undefined {
  const [y, m] = key.split('-').map(Number)
  const length = new Date(y, m, 0).getDate()
  const dates = lastNDays(length, `${key}-${String(length).padStart(2, '0')}`)
  const days = historyDays(data, dates, exById)
  const trained = days.filter((d) => d.acts.length > 0).length
  if (trained === 0) return undefined
  return {
    kind: 'month',
    key,
    name: enDate(dates[0], { month: 'long', year: 'numeric' }),
    offset: (parseDateKey(dates[0]).getDay() + 6) % 7,
    days: days.map((d) => (d.date > today && d.acts.length === 0 ? null : d.acts)),
    trained,
    // Chỉ cộng tạ ở phòng gym, xem `ShareSession.unit`.
    kg: Math.round(
      dates.reduce(
        (sum, date) =>
          sum +
          summarize(
            (data.days[date]?.lifts ?? []).filter(
              (e) => exById.get(e.exerciseId)?.mode === 'gym',
            ),
            exById,
            data.settings.weightKg,
          ).volume,
        0,
      ),
    ),
    km: days.reduce((sum, d) => sum + d.km, 0),
  }
}

const monthBefore = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return dateKey(new Date(y, m - 2, 1)).slice(0, 7)
}

/** Đầu tháng thì lịch còn trống: chừng này ngày trở xuống thì mở tháng trước ra. */
const FRESH_MONTH_DAYS = 7

export type ShareFocus = LiftMode | 'run' | 'month'

export interface ShareData {
  session?: ShareSession
  run?: ShareRun
  /** tháng đang xem trước, tháng kia sau; chỉ gồm tháng có tập */
  months: ShareMonth[]
}

/**
 * Mở từ một buổi: chỉ lấy buổi tập và buổi chạy của đúng ngày đó. Mở từ Lịch sử
 * (`month`): lấy buổi gần nhất của mỗi loại, để thẻ nào cũng có số liệu.
 */
export function shareData(
  data: AppData,
  date: string,
  focus: ShareFocus,
  exById: ExMap,
  today = dateKey(),
): ShareData {
  const done = (d: string, mode: LiftMode) =>
    isSessionLocked(data.days[d], mode, exById, today) ? shareSession(data, d, mode, exById) : undefined

  let session: ShareSession | undefined
  let run: ShareRun | undefined
  if (focus === 'month') {
    const dates = liftDates(data).filter((d) => d <= date).reverse()
    for (const d of dates) {
      session = done(d, 'gym') ?? done(d, 'calisthenic')
      if (session) break
    }
    const last = recentRuns(data, date, 1)[0]
    run = last && shareRun(data, last.date)
  } else {
    session =
      focus === 'calisthenic'
        ? done(date, 'calisthenic')
        : (done(date, 'gym') ?? done(date, 'calisthenic'))
    run = shareRun(data, date)
  }

  const now = date.slice(0, 7)
  const keys = [now, monthBefore(now)]
  if (date === today && Number(date.slice(8)) <= FRESH_MONTH_DAYS) keys.reverse()
  return { session, run, months: keys.flatMap((k) => shareMonth(data, k, exById, today) ?? []) }
}
