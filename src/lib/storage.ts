import { SEED_EXERCISES } from '../data/exercises'
import { dateKey } from './dates'
import { DEFAULT_SETTINGS, dayTypesFor } from './dayTypes'
import { normalizeExercise } from './muscles'
import type {
  AppData,
  DayLog,
  Exercise,
  DayType,
  LiftEntry,
  LiftMode,
  LiftSet,
  PlanItem,
  WalkLog,
  WorkoutTemplate,
} from './types'

const KEY = 'nutrition-tracker-v1'
const VERSION = 4

function emptyData(): AppData {
  return {
    version: VERSION,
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

/**
 * Bù các trường còn thiếu. Dữ liệu từ máy này, file backup hay Supabase đều có thể
 * do bản cũ ghi, chưa có cài đặt mới thêm — thiếu thì lấy mặc định.
 */
function complete(d: Partial<AppData>): AppData {
  return {
    ...emptyData(),
    ...d,
    version: VERSION,
    settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) },
  }
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyData()
    return complete(JSON.parse(raw) as Partial<AppData>)
  } catch {
    // Corrupt storage must not brick the app — start clean rather than crash.
    return emptyData()
  }
}

let data: AppData = typeof localStorage === 'undefined' ? emptyData() : load()
const listeners = new Set<() => void>()

/**
 * `local` = người dùng vừa sửa trên máy này, cần đẩy lên Supabase.
 * `remote` = vừa kéo từ Supabase về, không được đánh dấu để đẩy ngược lên.
 */
export type CommitOrigin = 'local' | 'remote'
type CommitListener = (prev: AppData, next: AppData, origin: CommitOrigin) => void
const commitListeners = new Set<CommitListener>()

function commit(next: AppData, origin: CommitOrigin = 'local') {
  const prev = data
  data = next
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch (err) {
    console.error('Không lưu được dữ liệu', err)
  }
  commitListeners.forEach((l) => l(prev, next, origin))
  listeners.forEach((l) => l())
}

export const store = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  get: () => data,
  /** Lớp đồng bộ nghe mọi lần ghi để biết ngày nào vừa đổi. */
  onCommit(l: CommitListener) {
    commitListeners.add(l)
    return () => commitListeners.delete(l)
  },
  /** Ghi dữ liệu kéo từ Supabase về — không kích hoạt đẩy ngược lên. */
  applyRemote(fn: (d: AppData) => AppData) {
    commit(complete(fn(data)), 'remote')
  },
}

function update(fn: (d: AppData) => AppData) {
  commit(fn(data))
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

// ---------------- exercises ----------------

const SEED_BY_ID = new Map(SEED_EXERCISES.map((e) => [e.id, e]))

/**
 * Bài có sẵn + bài tự thêm, GỒM CẢ bài đã xoá: lịch sử và biểu đồ cần tên và quy ước
 * kg của chúng. Chỗ nào cho người dùng chọn bài thì dùng `activeExercises`.
 * Bản custom trùng id sẽ ghi đè bài gốc (đổi tên, đổi quy ước kg).
 * Bản lưu từ thời nhóm split được quy về nhóm cơ ngay lúc đọc.
 */
export function allExercises(d: AppData = data): Exercise[] {
  const custom = (d.customExercises ?? []).map((e) => normalizeExercise(e, SEED_BY_ID.get(e.id)))
  const overridden = new Set(custom.map((e) => e.id))
  return [...SEED_EXERCISES.filter((e) => !overridden.has(e.id)), ...custom]
}

/** Các bài còn dùng — bỏ những bài người dùng đã xoá khỏi app. */
export function activeExercises(d: AppData = data): Exercise[] {
  return allExercises(d).filter((e) => !e.deleted)
}

export function exerciseMap(d: AppData = data): Map<string, Exercise> {
  return new Map(allExercises(d).map((e) => [e.id, e]))
}

export function saveExercise(ex: Omit<Exercise, 'id'> & { id?: string }) {
  const id = ex.id ?? `ex-${uid()}`
  const isSeed = SEED_EXERCISES.some((s) => s.id === id)
  update((d) => {
    // Sửa quy ước kg của một bài đã xoá (mở từ buổi cũ) không làm bài sống lại.
    const deleted = (d.customExercises ?? []).find((e) => e.id === id)?.deleted
    return {
      ...d,
      customExercises: [
        ...(d.customExercises ?? []).filter((e) => e.id !== id),
        { ...ex, id, custom: !isSeed, ...(deleted ? { deleted } : {}) } as Exercise,
      ],
    }
  })
  return id
}

/** Bỏ bản ghi đè để bài có sẵn quay về tên và thiết lập gốc. */
export function resetExercise(id: string) {
  if (!SEED_BY_ID.has(id)) return
  update((d) => ({
    ...d,
    customExercises: (d.customExercises ?? []).filter((e) => e.id !== id),
  }))
}

/**
 * Xoá bài khỏi app, cả bài có sẵn lẫn bài tự thêm. Chỉ đánh dấu chứ không bỏ bản
 * ghi, xem `Exercise.deleted`. Bài đang nằm trong kế hoạch hôm nay thì gỡ ra luôn;
 * set đã tập vẫn giữ.
 */
export function deleteExercises(ids: string[], today = dateKey()) {
  const drop = new Set(ids)
  update((d) => {
    const gone = allExercises(d)
      .filter((e) => drop.has(e.id))
      .map((e) => ({ ...e, deleted: true }))
    const days = Object.fromEntries(
      Object.entries(d.days).map(([date, day]) => {
        if (date < today || !day.plan?.some((p) => drop.has(p.exerciseId))) return [date, day]
        const plan = day.plan.filter((p) => !drop.has(p.exerciseId))
        return [date, { ...day, plan: plan.length > 0 ? plan : undefined }]
      }),
    )
    return {
      ...d,
      days,
      customExercises: [...(d.customExercises ?? []).filter((e) => !drop.has(e.id)), ...gone],
    }
  })
}

const sameExercise = (a: Exercise, b: Exercise) => {
  const key = (e: Exercise) =>
    JSON.stringify([
      e.name,
      e.group,
      e.subs ?? [],
      e.mode,
      e.gear,
      Boolean(e.perSide),
      Boolean(e.unilateral),
      e.note ?? '',
      e.kgStep ?? 0,
    ])
  return key(a) === key(b)
}

/** Đưa bài đã xoá trở lại. Bài có sẵn chưa từng sửa thì bỏ luôn bản ghi đè. */
export function restoreExercise(id: string) {
  const seed = SEED_BY_ID.get(id)
  update((d) => ({
    ...d,
    customExercises: (d.customExercises ?? []).flatMap((e) => {
      if (e.id !== id) return [e]
      const { deleted: _deleted, ...rest } = e
      return seed && sameExercise(normalizeExercise(rest, seed), seed) ? [] : [rest]
    }),
  }))
}

export function isOverriddenSeedExercise(id: string, d: AppData = data): boolean {
  return (
    SEED_EXERCISES.some((e) => e.id === id) &&
    (d.customExercises ?? []).some((e) => e.id === id)
  )
}

// ---------------- days ----------------

export function getDay(date: string, d: AppData = data): DayLog {
  return d.days[date] ?? { date, entries: [] }
}

function withDay(d: AppData, date: string, fn: (day: DayLog) => DayLog): AppData {
  const day = d.days[date] ?? { date, entries: [] }
  return { ...d, days: { ...d.days, [date]: fn(day) } }
}

export function setDayField(date: string, patch: Partial<DayLog>) {
  update((d) => withDay(d, date, (day) => ({ ...day, ...patch })))
}

// ---------------- lifts ----------------

/**
 * Bỏ set trống để một bài mở 3 dòng nhưng chỉ tập 2 set không đẻ ra set 0×0.
 * Nấc drop trống cũng bỏ, và set không còn nấc nào thì không giữ mảng rỗng.
 */
function cleanSets(sets: LiftSet[]): LiftSet[] {
  return sets
    .filter((s) => s.reps > 0 && s.kg >= 0)
    .map((s) => {
      const drops = (s.drops ?? []).filter((d) => d.reps > 0 && d.kg >= 0)
      return drops.length > 0 ? { reps: s.reps, kg: s.kg, drops } : { reps: s.reps, kg: s.kg }
    })
}

/**
 * Ghi set cho một bài trong ngày. Sets rỗng = xoá bài khỏi buổi tập.
 * Một bài chỉ có một entry mỗi ngày — tập lại bài đó thì thêm set vào entry cũ.
 */
export function setLiftEntry(date: string, exerciseId: string, sets: LiftSet[]) {
  const clean = cleanSets(sets)
  update((d) =>
    withDay(d, date, (day) => {
      const lifts = day.lifts ?? []
      const existing = lifts.find((e) => e.exerciseId === exerciseId)
      if (clean.length === 0) {
        return { ...day, lifts: lifts.filter((e) => e.exerciseId !== exerciseId) }
      }
      if (existing) {
        return {
          ...day,
          lifts: lifts.map((e) =>
            e.exerciseId === exerciseId ? { ...e, sets: clean } : e,
          ),
        }
      }
      const entry: LiftEntry = { id: uid(), exerciseId, sets: clean, ts: Date.now() }
      return { ...day, lifts: [...lifts, entry], dayTypes: withLift(day.dayTypes) }
    }),
  )
}

/**
 * Log một buổi tập vào ngày đã tự tay đánh dấu "Nghỉ" là mâu thuẫn — sửa nhãn theo
 * việc thực tế đã làm. Ngày chưa chọn tay thì để nguyên: `dayTypesFor` tự suy ra.
 */
function withLift(current?: DayType[]): DayType[] | undefined {
  if (!current) return undefined
  if (current.includes('lift')) return current
  return [...current.filter((t) => t !== 'rest'), 'lift']
}

export function removeLiftEntry(date: string, exerciseId: string) {
  setLiftEntry(date, exerciseId, [])
}

// ---------------- nhãn ngày ----------------

/**
 * Ghi nhãn ngày. 'rest' loại trừ hai nhãn kia — không thể vừa nghỉ vừa tập.
 * Mảng rỗng = xoá lựa chọn tay, quay về suy diễn theo lịch tuần.
 */
export function setDayTypes(date: string, types: DayType[]) {
  const clean = types.includes('rest') ? (['rest'] as DayType[]) : types
  setDayField(date, {
    dayTypes: clean,
    // `isRunDay` là trường cũ, giữ đồng bộ để dữ liệu backup cũ không lệch
    isRunDay: clean.includes('run'),
    // Turbo là biến thể của ngày chạy — bỏ nhãn chạy thì không còn turbo nữa.
    // Chọn buổi tạ cũng huỷ turbo: hai nhãn này loại trừ nhau.
    ...(clean.includes('run') && !clean.includes('lift') ? {} : { turbo: undefined }),
  })
}

/**
 * Ngày chạy có kèm calisthenic. Chỉ có nghĩa khi ngày đang mang nhãn 'run'.
 * Turbo loại trừ buổi tạ: chạy + thể trọng trong cùng một ngày thì không xếp
 * thêm buổi tạ phòng gym nữa, nên bật Turbo là gỡ luôn nhãn 'lift'.
 */
export function setTurbo(date: string, on: boolean) {
  if (!on) {
    setDayField(date, { turbo: undefined })
    return
  }
  update((d) =>
    withDay(d, date, (day) => {
      const types = dayTypesFor(date, d.settings, day).filter(
        (t) => t !== 'lift' && t !== 'rest',
      )
      const next: DayType[] = types.includes('run') ? types : [...types, 'run']
      return { ...day, turbo: true, dayTypes: next, isRunDay: true }
    }),
  )
}

/**
 * Xoá buổi tập của một chế độ: chỉ các bài thuộc `exerciseIds`, để xoá buổi gym
 * không cuốn luôn buổi calisthenic cùng ngày. Bỏ luôn dấu đã chốt của chế độ đó —
 * không thì buổi tập lại từ đầu trong ngày sẽ khoá ngay từ set đầu tiên.
 */
export function clearWorkout(date: string, exerciseIds: string[], mode?: LiftMode) {
  const drop = new Set(exerciseIds)
  update((d) =>
    withDay(d, date, (day) => {
      const lifts = (day.lifts ?? []).filter((e) => !drop.has(e.exerciseId))
      const plan = (day.plan ?? []).filter((p) => !drop.has(p.exerciseId))
      return {
        ...day,
        lifts: lifts.length > 0 ? lifts : undefined,
        plan: plan.length > 0 ? plan : undefined,
        liftDone: mode ? withoutMode(day.liftDone, mode) : day.liftDone,
      }
    }),
  )
}

const withoutMode = (modes: LiftMode[] | undefined, mode: LiftMode) => {
  const rest = (modes ?? []).filter((m) => m !== mode)
  return rest.length > 0 ? rest : undefined
}

/** Chốt buổi tập của một chế độ (bấm Hoàn thành) hoặc mở lại để sửa. */
export function setLiftDone(date: string, mode: LiftMode, done: boolean) {
  update((d) =>
    withDay(d, date, (day) => {
      const has = (day.liftDone ?? []).includes(mode)
      if (has === done) return day
      return {
        ...day,
        liftDone: done ? [...(day.liftDone ?? []), mode] : withoutMode(day.liftDone, mode),
      }
    }),
  )
}

/** Ghi buổi đi bộ dốc của ngày; `undefined` = xoá. */
export function setWalk(date: string, walk: WalkLog | undefined) {
  setDayField(date, { walk })
}

/** Nhớ số giây nghỉ của một bài — lần sau tick set bài đó, đồng hồ chạy từ số này. */
export function setRestSec(exerciseId: string, sec: number) {
  update((d) => ({ ...d, restSec: { ...(d.restSec ?? {}), [exerciseId]: sec } }))
}

// ---------------- kế hoạch & buổi mẫu ----------------

/**
 * Thêm bài vào kế hoạch của ngày. Bài đã có trong kế hoạch thì giữ bản cũ —
 * bấm "Log sẵn" hai lần không nhân đôi số bài.
 */
export function addToPlan(date: string, items: PlanItem[]) {
  update((d) =>
    withDay(d, date, (day) => {
      const plan = day.plan ?? []
      const have = new Set(plan.map((p) => p.exerciseId))
      const fresh = items.filter((p) => !have.has(p.exerciseId))
      return { ...day, plan: [...plan, ...fresh] }
    }),
  )
}

const ran = (day: DayLog) => (day.run?.distanceKm ?? 0) > 0

/** Kế hoạch chỉ còn các bài đã có set trong log — đổi buổi không đụng tới phần đã tập. */
const loggedPlan = (day: DayLog) => {
  const logged = new Set((day.lifts ?? []).map((e) => e.exerciseId))
  return (day.plan ?? []).filter((p) => logged.has(p.exerciseId))
}

const hasMode = (day: DayLog, mode: LiftMode, exById: Map<string, Exercise>) =>
  (day.lifts ?? []).some((e) => exById.get(e.exerciseId)?.mode === mode)

/**
 * Chọn buổi tập cho ngày: thay kế hoạch chưa tập bằng các bài này và đổi nhãn ngày
 * theo. Đã chạy rồi thì giữ nhãn chạy — chạy + calisthenic là ngày Turbo.
 * `items` rỗng = tập tự do, tự thêm bài.
 */
export function chooseWorkout(date: string, mode: LiftMode, items: PlanItem[]) {
  update((d) => {
    const exById = exerciseMap(d)
    return withDay(d, date, (day) => {
      const kept = loggedPlan(day)
      const have = new Set(kept.map((p) => p.exerciseId))
      const plan = [...kept, ...items.filter((p) => !have.has(p.exerciseId))]
      const turbo = ran(day) && mode === 'calisthenic' && !hasMode(day, 'gym', exById)
      const dayTypes: DayType[] = !ran(day) ? ['lift'] : turbo ? ['run'] : ['run', 'lift']
      return {
        ...day,
        plan: plan.length > 0 ? plan : undefined,
        dayTypes,
        isRunDay: ran(day),
        turbo: turbo || undefined,
        liftDone: withoutMode(day.liftDone, mode),
      }
    })
  })
}

/** Chọn chạy bộ cho ngày. Đã tập calisthenic rồi thì thành ngày Turbo. */
export function chooseRun(date: string) {
  update((d) => {
    const exById = exerciseMap(d)
    return withDay(d, date, (day) => {
      const plan = loggedPlan(day)
      const gym = hasMode(day, 'gym', exById)
      return {
        ...day,
        plan: plan.length > 0 ? plan : undefined,
        dayTypes: gym ? ['run', 'lift'] : ['run'],
        isRunDay: true,
        turbo: (!gym && hasMode(day, 'calisthenic', exById)) || undefined,
      }
    })
  })
}

/** Chọn nghỉ: bỏ luôn kế hoạch chưa tập. */
export function chooseRest(date: string) {
  clearPlan(date)
  setDayTypes(date, ['rest'])
}

/** Bỏ các bài thuộc `exerciseIds` khỏi kế hoạch; không truyền gì = bỏ cả kế hoạch. */
export function clearPlan(date: string, exerciseIds?: string[]) {
  update((d) =>
    withDay(d, date, (day) => {
      if (!exerciseIds) return { ...day, plan: undefined }
      const drop = new Set(exerciseIds)
      const plan = (day.plan ?? []).filter((p) => !drop.has(p.exerciseId))
      return { ...day, plan: plan.length > 0 ? plan : undefined }
    }),
  )
}

export function saveWorkoutTemplate(t: Omit<WorkoutTemplate, 'id'> & { id?: string }) {
  const id = t.id ?? uid()
  update((d) => ({
    ...d,
    workoutTemplates: [...(d.workoutTemplates ?? []).filter((x) => x.id !== id), { ...t, id }],
  }))
  return id
}

export function deleteWorkoutTemplate(id: string) {
  update((d) => ({
    ...d,
    workoutTemplates: (d.workoutTemplates ?? []).filter((t) => t.id !== id),
  }))
}

// ---------------- settings ----------------

export function setSettings(patch: Partial<AppData['settings']>) {
  update((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
}

// ---------------- backup ----------------

export function exportJSON(): string {
  return JSON.stringify(data, null, 2)
}

export function importJSON(raw: string): { ok: true } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<AppData>
    if (typeof parsed !== 'object' || parsed === null || !parsed.days) {
      return { ok: false, error: 'File không đúng định dạng backup.' }
    }
    commit(complete(parsed))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: `Không đọc được file: ${(err as Error).message}` }
  }
}

export function downloadBackup() {
  const blob = new Blob([exportJSON()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `fitness-backup-${dateKey()}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function resetAll() {
  commit(emptyData())
}

/**
 * Ghi đè toàn bộ state trong đúng một lần commit. Dùng cho nút nạp dữ liệu mẫu:
 * dựng 7 ngày qua API từng-hành-động sẽ là hơn trăm lần ghi localStorage liên tiếp.
 */
export function replaceAll(next: AppData) {
  commit(complete(next))
}

/** State rỗng để dựng dữ liệu mẫu từ đầu mà không phải nhân bản `emptyData`. */
export function blankData(): AppData {
  return emptyData()
}
