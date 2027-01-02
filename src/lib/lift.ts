import { dateKey } from './dates'
import { shiftDate } from './format'
import { sessionGroups } from './muscles'
import type {
  AppData,
  DayLog,
  Exercise,
  LiftEntry,
  LiftGear,
  LiftGroup,
  LiftMode,
  LiftRules,
  LiftSet,
  PlanItem,
  WorkoutTemplate,
} from './types'

export const GEAR_LABELS: Record<LiftGear, string> = {
  stack: 'Máy / cáp',
  db: 'Tạ đơn',
  bar: 'Thanh đòn',
  smith: 'Thanh Smith',
  body: 'Thể trọng',
}

/** Bài thể trọng: tải là chính cơ thể, kg nhập thêm chỉ là phần đeo thêm. */
export function isBodyweight(ex: Exercise): boolean {
  return ex.gear === 'body'
}

/** Số nhập là mỗi bên thì tải thật gấp đôi. */
export function sideFactor(ex: Exercise): number {
  return ex.perSide ? 2 : 1
}

/**
 * kg quy về "tổng hai bên" để so sánh giữa các bài — vẫn là số máy, không phải tải thực.
 * Bài thể trọng: tải là cân nặng cơ thể cộng phần đeo thêm, nếu không mọi set
 * tay không đều ra volume 0 và biểu đồ calisthenic sẽ phẳng lì.
 */
export function effectiveKg(ex: Exercise, kg: number, bodyKg = 0): number {
  if (isBodyweight(ex)) return bodyKg + kg
  return kg * sideFactor(ex)
}

/**
 * Bài tập lần lượt từng tay/chân: rep ghi là của MỘT bên (bên yếu hơn), bên kia
 * làm bằng số đó — volume nhân đôi. Không đụng 1RM: sức nâng vẫn là của một bên.
 */
export function repFactor(ex: Exercise): number {
  return ex.unilateral ? 2 : 1
}

/** Volume một set, cộng cả các nấc dropset. */
export function setVolume(ex: Exercise, s: LiftSet, bodyKg = 0): number {
  const main = effectiveKg(ex, s.kg, bodyKg) * s.reps
  const total = (s.drops ?? []).reduce(
    (sum, d) => sum + effectiveKg(ex, d.kg, bodyKg) * d.reps,
    main,
  )
  return total * repFactor(ex)
}

export const rulesOf = (ex: Exercise): LiftRules => ({
  gear: ex.gear,
  perSide: Boolean(ex.perSide),
  unilateral: Boolean(ex.unilateral),
})

/** Bài nhìn theo thiết lập lúc tập entry này, xem `LiftEntry.rules`. */
export function asLogged(ex: Exercise, e: Pick<LiftEntry, 'rules'> | undefined): Exercise {
  return e?.rules ? { ...ex, ...e.rules } : ex
}

/** `bodyKg` chỉ dùng cho entry chưa ghi cân nặng lúc tập. */
export function entryVolume(ex: Exercise, e: LiftEntry, bodyKg = 0): number {
  const logged = asLogged(ex, e)
  return e.sets.reduce((sum, s) => sum + setVolume(logged, s, e.bodyKg ?? bodyKg), 0)
}

/** Rep của một set, gồm cả rep ở các nấc dropset. */
export function setReps(s: LiftSet): number {
  return (s.drops ?? []).reduce((sum, d) => sum + d.reps, s.reps)
}

export function entryReps(e: LiftEntry): number {
  return e.sets.reduce((sum, s) => sum + setReps(s), 0)
}

export const DEFAULT_KG_STEP = 2.5

export function kgStepFor(ex: Exercise): number {
  return ex.kgStep && ex.kgStep > 0 ? ex.kgStep : DEFAULT_KG_STEP
}

/**
 * Bấm −/+ một nấc. Số lẻ so với bước nhảy thì bắt về nấc gần nhất theo chiều
 * bấm: 46 + (bước 2,5) ra 47,5 chứ không ra 48,5 — con số trên máy luôn là bội
 * của nấc tạ. Làm tròn 2 chữ số để 0,1 + 0,2 không lòi ra 0,30000000000000004.
 */
export function stepValue(value: number, step: number, dir: 1 | -1): number {
  const k = value / step
  const next = dir > 0 ? (Math.floor(k + 1e-6) + 1) * step : (Math.ceil(k - 1e-6) - 1) * step
  return Math.max(0, Math.round(next * 100) / 100)
}

/** Kg gợi ý cho nấc drop tiếp theo: giảm ~20%, làm tròn xuống nấc tạ. */
export function suggestDropKg(prevKg: number, step: number): number {
  if (prevKg <= 0) return 0
  const target = prevKg * 0.8
  return Math.max(0, Math.round(Math.floor(target / step + 1e-6) * step * 100) / 100)
}

/** Set nặng nhất; cùng mức tạ thì set nhiều rep hơn thắng. */
export function topSet(e: Pick<LiftEntry, 'sets'>): LiftSet | undefined {
  return e.sets.reduce<LiftSet | undefined>((best, s) => {
    if (!best) return s
    if (s.kg !== best.kg) return s.kg > best.kg ? s : best
    return s.reps > best.reps ? s : best
  }, undefined)
}

/**
 * 1RM ước tính theo công thức Epley: kg × (1 + reps/30).
 * Dùng để so một set 8 rep với một set 12 rep của cùng bài. Trên ~12 rep công thức
 * thổi số lên khá nhiều, nên `reliableE1rm` đánh dấu những set đó là tham khảo.
 */
export function e1rm(ex: Exercise, s: LiftSet, bodyKg = 0): number {
  if (s.reps <= 0) return 0
  const load = effectiveKg(ex, s.kg, bodyKg)
  if (load <= 0) return 0
  return load * (1 + s.reps / 30)
}

export function reliableE1rm(s: LiftSet): boolean {
  return s.reps > 0 && s.reps <= 12
}

/**
 * 1RM dùng để so buổi này với buổi kia nên mọi buổi lấy CÙNG một cân nặng, cố ý bỏ qua
 * `e.bodyKg`: tăng 2 kg mà vẫn hít xà 10 cái thì không phải kỷ lục mới.
 */
export function bestE1rm(ex: Exercise, e: LiftEntry, bodyKg = 0): number {
  const logged = asLogged(ex, e)
  return e.sets.reduce((best, s) => Math.max(best, e1rm(logged, s, bodyKg)), 0)
}

/** "22 kg/bên × 10", hoặc "tay không × 12" cho bài thể trọng */
export function setLabel(ex: Exercise, s: LiftSet): string {
  return `${kgLabel(ex, s.kg)} × ${s.reps}`
}

/** "22 kg/bên" · "55 kg" · "tay không" · "+8 kg" */
export function kgLabel(ex: Exercise, kg: number): string {
  const num = Number(kg.toFixed(2)).toLocaleString('vi-VN')
  if (isBodyweight(ex)) return kg > 0 ? `+${num} kg` : 'tay không'
  return ex.perSide ? `${num} kg/bên` : `${num} kg`
}

export interface SessionSummary {
  exercises: number
  sets: number
  reps: number
  volume: number
}

export function summarize(
  entries: LiftEntry[],
  exById: Map<string, Exercise>,
  bodyKg = 0,
): SessionSummary {
  let sets = 0
  let reps = 0
  let volume = 0
  for (const e of entries) {
    const ex = exById.get(e.exerciseId)
    if (!ex) continue
    sets += e.sets.length
    reps += entryReps(e)
    volume += entryVolume(ex, e, bodyKg)
  }
  return { exercises: entries.length, sets, reps, volume }
}

/** Các ngày có log tạ, cũ -> mới. `mode` lọc riêng gym hoặc calisthenic. */
export function liftDates(
  data: AppData,
  mode?: LiftMode,
  exById?: Map<string, Exercise>,
): string[] {
  return Object.keys(data.days)
    .filter((d) => {
      const lifts = data.days[d]?.lifts ?? []
      if (lifts.length === 0) return false
      if (!mode || !exById) return true
      return lifts.some((e) => exById.get(e.exerciseId)?.mode === mode)
    })
    .sort()
}

/**
 * Buổi của một chế độ đã chốt chưa: có set trong log, và hoặc đã bấm Hoàn thành,
 * hoặc là ngày đã qua. Buổi chốt rồi bấm vào chỉ xem tổng kết; muốn sửa phải mở
 * lại có xác nhận. Ngày đã qua không cần cờ — buổi hôm qua quên bấm Hoàn thành
 * thì hôm nay cũng đã xong.
 */
export function isSessionLocked(
  day: DayLog | undefined,
  mode: LiftMode,
  exById: Map<string, Exercise>,
  today = dateKey(),
): boolean {
  if (!day) return false
  const logged = (day.lifts ?? []).some((e) => exById.get(e.exerciseId)?.mode === mode)
  if (!logged) return false
  return day.date < today || (day.liftDone ?? []).includes(mode)
}

export interface LiftPoint {
  date: string
  entry: LiftEntry
  top: LiftSet
  e1rm: number
  volume: number
}

/** Lịch sử một bài, cũ -> mới. Ngày nào tập bài đó nhiều lần thì gộp lại. */
export function exerciseHistory(
  data: AppData,
  ex: Exercise,
  end?: string,
  bodyKg = 0,
): LiftPoint[] {
  const out: LiftPoint[] = []
  for (const date of liftDates(data)) {
    if (end && date > end) continue
    const entries = (data.days[date]?.lifts ?? []).filter((e) => e.exerciseId === ex.id)
    if (entries.length === 0) continue
    const merged: LiftEntry = {
      ...entries[0],
      sets: entries.flatMap((e) => e.sets),
    }
    const top = topSet(merged)
    if (!top) continue
    out.push({
      date,
      entry: merged,
      top,
      e1rm: bestE1rm(ex, merged, bodyKg),
      volume: entryVolume(ex, merged, bodyKg),
    })
  }
  return out
}

/** Lần tập gần nhất của bài, trước `before` — dùng để điền sẵn set lần này. */
export function lastSetsFor(
  data: AppData,
  exerciseId: string,
  before: string,
): { date: string; sets: LiftSet[]; rules?: LiftRules } | undefined {
  const dates = liftDates(data).filter((d) => d < before)
  for (let i = dates.length - 1; i >= 0; i--) {
    const date = dates[i]
    const entries = (data.days[date]?.lifts ?? []).filter((e) => e.exerciseId === exerciseId)
    const sets = entries.flatMap((e) => e.sets)
    if (sets.length > 0) return { date, sets, rules: entries[0].rules }
  }
  return undefined
}

/** Kỷ lục e1RM trước ngày đang xét — để gắn nhãn PR. */
export function priorBestE1rm(
  data: AppData,
  ex: Exercise,
  before: string,
  bodyKg = 0,
): number {
  return exerciseHistory(data, ex, undefined, bodyKg)
    .filter((p) => p.date < before)
    .reduce((best, p) => Math.max(best, p.e1rm), 0)
}

/**
 * "22,5" và "22.5" đều ra 22.5 — máy nào cũng in dấu phẩy, bàn phím số nào cũng
 * gõ dấu chấm. Chuỗi rỗng hoặc rác trả về 0 chứ không NaN.
 */
export function parseKg(text: string): number {
  const v = Number(text.trim().replace(',', '.'))
  return Number.isFinite(v) && v >= 0 ? v : 0
}

/** 12340 -> "12,3k" — volume là số to, nhãn biểu đồ không cần đủ chữ số. */
export function volumeShort(kg: number): string {
  if (kg >= 1000) return `${Number((kg / 1000).toFixed(1)).toLocaleString('vi-VN')}k`
  return String(Math.round(kg))
}

/** "22,5×8", dropset thành "22,5×8↘17,5×6" — gọn cho danh sách set. */
export function shortSet(s: LiftSet): string {
  const part = (kg: number, reps: number) =>
    `${Number(kg.toFixed(2)).toLocaleString('vi-VN')}×${reps}`
  return [part(s.kg, s.reps), ...(s.drops ?? []).map((d) => part(d.kg, d.reps))].join('↘')
}

// ---------------- bắt đầu buổi: lần trước, buổi mẫu, kế hoạch ----------------

export interface PastSession {
  date: string
  entries: LiftEntry[]
}

/**
 * Các buổi gần nhất trước `before` của đúng chế độ, mới nhất trước — để chọn
 * một buổi lặp lại. Không lọc theo nhóm: buổi nào cũng mang nhãn nhóm cơ suy từ
 * bài đã tập, nhìn là biết.
 */
export function recentSessions(
  data: AppData,
  mode: LiftMode,
  before: string,
  exById: Map<string, Exercise>,
  limit = 3,
): PastSession[] {
  const out: PastSession[] = []
  const dates = liftDates(data).filter((d) => d < before)
  for (let i = dates.length - 1; i >= 0 && out.length < limit; i--) {
    const entries = (data.days[dates[i]]?.lifts ?? []).filter(
      (e) => exById.get(e.exerciseId)?.mode === mode,
    )
    if (entries.length > 0) out.push({ date: dates[i], entries })
  }
  return out
}

export interface SessionCompare {
  date: string
  /** các nhóm cơ cả hai buổi cùng tập — chỉ volume của các nhóm này được đem so */
  groups: LiftGroup[]
  /** volume buổi đó trên các nhóm chung */
  volume: number
  /** volume buổi này so với buổi đó trên các nhóm chung, % — 8 nghĩa là nặng hơn 8% */
  pct: number
}

/**
 * So với buổi gần nhất trước `date` tập cùng nhóm cơ: hai buổi phải chung ít nhất
 * một nửa số nhóm (Jaccard ≥ 0,5). Buổi ngực–tay sau so với buổi lưng–tay trước
 * thì ±% chẳng nói lên gì. Chỉ so phần volume của nhóm chung: hôm nay chỉ tập
 * ngực, buổi trước ngực + tay sau, thì đem ngực so với ngực chứ không báo tụt 70%.
 */
export function compareWithPrevious(
  data: AppData,
  mode: LiftMode,
  date: string,
  entries: LiftEntry[],
  exById: Map<string, Exercise>,
  bodyKg = 0,
): SessionCompare | undefined {
  const mine = sessionGroups(entries, exById)
  if (mine.length === 0) return undefined
  const volumeIn = (list: LiftEntry[], groups: LiftGroup[]) =>
    summarize(
      list.filter((e) => {
        const g = exById.get(e.exerciseId)?.group
        return g !== undefined && groups.includes(g)
      }),
      exById,
      bodyKg,
    ).volume
  for (const past of recentSessions(data, mode, date, exById, Infinity)) {
    const theirs = sessionGroups(past.entries, exById)
    const shared = mine.filter((g) => theirs.includes(g))
    const union = new Set([...mine, ...theirs]).size
    if (shared.length * 2 < union) continue
    const prev = volumeIn(past.entries, shared)
    if (prev <= 0) continue
    const now = volumeIn(entries, shared)
    return { date: past.date, groups: shared, volume: prev, pct: ((now - prev) / prev) * 100 }
  }
  return undefined
}

export interface SessionPr {
  ex: Exercise
  best: number
  /** kỷ lục 1RM ước tính trước buổi này */
  prior: number
}

/** Bài nào trong buổi vượt kỷ lục 1RM ước tính trước đó. Lần đầu tập bài thì không tính. */
export function sessionPrs(
  data: AppData,
  date: string,
  entries: LiftEntry[],
  exById: Map<string, Exercise>,
  bodyKg = 0,
): SessionPr[] {
  return entries.flatMap((e) => {
    const ex = exById.get(e.exerciseId)
    if (!ex) return []
    const best = bestE1rm(ex, e, bodyKg)
    const prior = priorBestE1rm(data, ex, date, bodyKg)
    return prior > 0 && best > prior ? [{ ex, best, prior }] : []
  })
}

/** Kế hoạch chép nguyên set của một buổi cũ. */
export function planFromSession(session: PastSession): PlanItem[] {
  return session.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets }))
}

/**
 * Kế hoạch từ buổi mẫu: đủ số set của mẫu, kg/rep lấy từ lần tập gần nhất.
 * Mẫu nhiều set hơn lần trước thì lặp lại set cuối; bài chưa tập bao giờ thì
 * để set trống cho người dùng tự điền.
 */
export function planFromTemplate(
  data: AppData,
  template: Partial<WorkoutTemplate> & Pick<WorkoutTemplate, 'items'>,
  date: string,
): PlanItem[] {
  return template.items.map((item) => {
    const last = lastSetsFor(data, item.exerciseId, date)?.sets ?? []
    const sets: LiftSet[] = Array.from({ length: Math.max(1, item.sets) }, (_, i) => {
      const src = last[Math.min(i, last.length - 1)]
      return src ? { ...src } : { kg: 0, reps: 0 }
    })
    return { exerciseId: item.exerciseId, sets }
  })
}

/** Các bài của buổi mẫu còn dùng được — bỏ bài đã xoá khỏi app. */
export function usableItems(
  items: WorkoutTemplate['items'],
  exById: Map<string, Exercise>,
): WorkoutTemplate['items'] {
  return items.filter((i) => {
    const ex = exById.get(i.exerciseId)
    return ex !== undefined && !ex.deleted
  })
}

/** Đủ từng này rep thì lên tạ thay vì thêm rep. */
export const REPS_TO_ADD_KG = 12

/**
 * Mục tiêu lần này: nhỉnh hơn lần trước một chút. Set nặng nhất thêm 1 rep; đã chạm
 * 12 rep thì lên một nấc tạ và lùi 2 rep (12 → 10). Các set ngang set nặng nhất đi
 * cùng, set khởi động và set sau đuối hơn giữ nguyên. Tay không thì chỉ thêm rep.
 */
export function targetSets(ex: Exercise, last: LiftSet[]): LiftSet[] {
  const top = topSet({ sets: last })
  if (!top || top.reps <= 0) return last
  const addKg = top.reps >= REPS_TO_ADD_KG && top.kg > 0
  return last.map((s) => {
    if (s.kg !== top.kg || s.reps !== top.reps) return s
    return addKg
      ? { ...s, kg: stepValue(s.kg, kgStepFor(ex), 1), reps: s.reps - 2 }
      : { ...s, reps: s.reps + 1 }
  })
}

/** Kế hoạch từ danh sách bài, kg/rep là mục tiêu tính từ lần tập gần nhất. */
export function planWithTargets(
  data: AppData,
  template: Pick<WorkoutTemplate, 'items'>,
  date: string,
  exById: Map<string, Exercise>,
): PlanItem[] {
  return planFromTemplate(data, { items: usableItems(template.items, exById) }, date).map((p) => ({
    ...p,
    sets: targetSets(exById.get(p.exerciseId)!, p.sets),
  }))
}

/**
 * Buổi gần nhất so với buổi trước đó của cùng bài, tính bằng %: 1RM ước tính (sức
 * nâng của set tốt nhất) và volume cả bài. Chưa đủ hai buổi thì `null`.
 */
export function lastChange(
  data: AppData,
  ex: Exercise,
  bodyKg: number,
): { e1rm: number; volume: number } | null {
  const history = exerciseHistory(data, ex, undefined, bodyKg)
  if (history.length < 2) return null
  const [prev, last] = history.slice(-2)
  const pct = (before: number, after: number) => (before > 0 ? ((after - before) / before) * 100 : 0)
  return { e1rm: pct(prev.e1rm, last.e1rm), volume: pct(prev.volume, last.volume) }
}

// ---------------- bài đang chững ----------------

/** Chừng này buổi liền không vượt mức tốt nhất thì coi là chững. */
export const STALL_SESSIONS = 3
/** Chỉ so trong 90 ngày: nghỉ dài rồi tập lại từ mức thấp không phải là chững. */
const STALL_WINDOW_DAYS = 90
/** Bỏ bài quá 4 tuần thì thôi, không nhắc nữa. */
const STALL_ACTIVE_DAYS = 28

export interface Stall {
  ex: Exercise
  /** số buổi đã tập kể từ buổi tốt nhất */
  sessions: number
  /** buổi tốt nhất và set nặng nhất (theo 1RM) của buổi đó: mức đang phải vượt */
  best: LiftPoint
  set: LiftSet
}

/**
 * Các bài tập đều mà 1RM ước tính không nhích lên, tính tới hết ngày `end`, chững lâu
 * nhất trước. Bài thể trọng cũng đo bằng 1RM: cùng một cân nặng thì thêm rep là tăng.
 */
export function stalledLifts(
  data: AppData,
  exercises: Exercise[],
  end: string,
  bodyKg = 0,
): Stall[] {
  const from = shiftDate(end, -STALL_WINDOW_DAYS)
  const active = shiftDate(end, -STALL_ACTIVE_DAYS)
  return exercises
    .flatMap((ex) => {
      const points = exerciseHistory(data, ex, end, bodyKg).filter((p) => p.date >= from)
      if (points.length <= STALL_SESSIONS || points[points.length - 1].date < active) return []
      let top = 0
      points.forEach((p, i) => {
        if (p.e1rm > points[top].e1rm + 1e-9) top = i
      })
      const sessions = points.length - 1 - top
      if (sessions < STALL_SESSIONS) return []
      const best = points[top]
      const set = best.entry.sets.reduce((a, b) =>
        e1rm(ex, b, bodyKg) > e1rm(ex, a, bodyKg) ? b : a,
      )
      return [{ ex, sessions, best, set }]
    })
    .sort((a, b) => b.sessions - a.sessions || a.ex.name.localeCompare(b.ex.name, 'en'))
}

// ---------------- đổi bài giữa buổi ----------------

/**
 * Các bài thay được cho `ex`: cùng nhóm cơ, chưa có trong buổi. Trùng nhiều phần cơ
 * đứng trước, rồi tới bài đã từng tập gần đây nhất.
 */
export function swapOptions(
  data: AppData,
  ex: Exercise,
  exercises: Exercise[],
  taken: ReadonlySet<string>,
  date: string,
): Exercise[] {
  const subs = ex.subs ?? []
  return exercises
    .filter((x) => x.group === ex.group && x.id !== ex.id && !taken.has(x.id))
    .map((x) => ({
      x,
      shared: (x.subs ?? []).filter((s) => subs.includes(s)).length,
      last: lastSetsFor(data, x.id, date)?.date ?? '',
    }))
    .sort(
      (a, b) =>
        b.shared - a.shared || b.last.localeCompare(a.last) || a.x.name.localeCompare(b.x.name, 'en'),
    )
    .map(({ x }) => x)
}
