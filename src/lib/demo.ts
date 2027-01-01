import { SEED_EXERCISES } from '../data/exercises'
import { lastNDays } from './format'
import { runBurnKcal } from './run'
import { blankData, replaceAll } from './storage'
import type {
  AppData,
  DayLog,
  DayType,
  LiftEntry,
  LiftGroup,
  LiftSet,
} from './types'

/**
 * Dữ liệu mẫu cho nút tua vít: dựng lại 7 ngày như thể app đã dùng cả tuần.
 * Mục đích duy nhất là bấm thử các màn hình (tiến bộ sức nâng, buổi chạy,
 * lịch sử) mà không phải ngồi log tay. Mỗi ngày một kiểu — cùng một con số lặp
 * lại bảy lần thì biểu đồ nào cũng phẳng và chẳng test được gì.
 */

const rnd = () => Math.random()
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1))
const around = (base: number, spread: number, digits = 0) =>
  Number((base + (rnd() * 2 - 1) * spread).toFixed(digits))
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

/** Lấy `count` phần tử khác nhau, thứ tự ngẫu nhiên. */
function sample<T>(xs: readonly T[], count: number): T[] {
  const pool = [...xs]
  const out: T[] = []
  while (out.length < count && pool.length > 0) {
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0])
  }
  return out
}

/** Các cặp nhóm cơ hay tập chung một buổi. */
const GYM_DAYS: LiftGroup[][] = [
  ['back', 'biceps', 'forearm'],
  ['chest', 'triceps'],
  ['legs', 'abs'],
  ['shoulder', 'triceps'],
]

/** Mức tạ hợp lý theo loại thiết bị — số người dùng đọc trên máy, không quy đổi. */
function kgFor(gear: string): number {
  switch (gear) {
    case 'stack':
      return int(4, 12) * 5
    case 'db':
      return int(3, 11) * 2
    case 'bar':
      return int(4, 14) * 5
    case 'smith':
      return int(2, 10) * 5
    default:
      return rnd() < 0.7 ? 0 : int(1, 4) * 5
  }
}

function setsFor(gear: string): LiftSet[] {
  const count = int(3, 4)
  const base = kgFor(gear)
  const reps = gear === 'body' ? int(8, 16) : int(6, 12)
  return Array.from({ length: count }, (_, i) => ({
    // set sau nặng dần hoặc tụt rep — giống buổi tập thật hơn là 4 set y hệt nhau
    kg: gear === 'body' ? base : Math.max(0, base + i * (rnd() < 0.5 ? 0 : 2.5)),
    reps: Math.max(4, reps - (rnd() < 0.45 ? i : 0)),
  }))
}

function liftsFor(mode: 'gym' | 'calisthenic', groups: LiftGroup[] | undefined, ts: number) {
  const pool = SEED_EXERCISES.filter(
    (e) => e.mode === mode && (mode === 'calisthenic' || !groups || groups.includes(e.group)),
  )
  const chosen = sample(pool, mode === 'gym' ? int(4, 6) : int(3, 5))
  return chosen.map<LiftEntry>((ex, i) => ({
    id: uid(),
    exerciseId: ex.id,
    sets: setsFor(ex.gear),
    ts: ts + i,
  }))
}

/** Kịch bản 7 ngày: xen kẽ chạy / gym / calisthenic / nghỉ, không lặp đều đặn. */
type Plan = 'run' | 'run-turbo' | 'gym' | 'calisthenic' | 'rest'

/** Sáu ngày trước hôm nay. Hôm nay luôn là 'run-turbo', xem `seedDemoWeek`. */
const WEEK_PLANS: Plan[] = ['gym', 'run', 'calisthenic', 'gym', 'rest', 'gym']

function buildDay(date: string, plan: Plan, weightKg: number): DayLog {
  const ts = new Date(`${date}T07:00:00`).getTime()
  const day: DayLog = {
    date,
    entries: [],
    weightKg: Number(weightKg.toFixed(1)),
    waistCm: Number(around(80 - (weightKg < 60 ? 1 : 0), 0.6, 1)),
  }

  const types: DayType[] = []

  if (plan === 'run' || plan === 'run-turbo') {
    types.push('run')
    const distanceKm = Number(around(7, 3, 2))
    const paceSec = int(320, 400)
    day.run = {
      distanceKm,
      durationSec: Math.round(distanceKm * paceSec),
      elevationM: int(5, 90),
      burnKcal: runBurnKcal(distanceKm, weightKg),
      source: 'manual',
    }
  }

  if (plan === 'run-turbo') {
    // Ngày chạy có kèm buổi thể trọng — đúng trường hợp cờ `turbo` sinh ra để
    // đánh dấu. Không gắn thêm nhãn 'lift': ngày Turbo loại trừ buổi tạ.
    day.turbo = true
    day.lifts = liftsFor('calisthenic', undefined, ts + 12 * 3600_000)
  }

  if (plan === 'gym') {
    types.push('lift')
    day.lifts = liftsFor('gym', pick(GYM_DAYS), ts + 11 * 3600_000)
  }

  if (plan === 'calisthenic') {
    types.push('lift')
    day.lifts = liftsFor('calisthenic', undefined, ts + 11 * 3600_000)
  }

  if (types.length === 0) types.push('rest')

  day.dayTypes = types
  day.isRunDay = types.includes('run')

  return day
}

/**
 * Nạp 7 ngày gần nhất (tính cả hôm nay) bằng dữ liệu ngẫu nhiên và GHI ĐÈ toàn bộ
 * state cũ. Trả về số ngày đã tạo để màn hình báo lại cho người dùng.
 */
export function seedDemoWeek(): { days: number; from: string; to: string } {
  const dates = lastNDays(7)
  const next: AppData = blankData()

  // cân nặng đi xuống dần từ đầu tuần, có nhiễu ngày-qua-ngày như cân thật
  let weight = 61.5

  // Sáu ngày trước xoay một đoạn ngẫu nhiên (bấm lại nút là ra tuần khác) nhưng
  // vẫn giữ nhịp tập hợp lý. Hôm nay chốt cứng là ngày Turbo để nạp xong nhìn
  // thấy ngay thẻ "Buổi chạy" đã cường hoá, khỏi phải lùi ngày đi tìm.
  const offset = int(0, WEEK_PLANS.length - 1)
  const plans: Plan[] = [
    ...WEEK_PLANS.map((_, i) => WEEK_PLANS[(i + offset) % WEEK_PLANS.length]),
    'run-turbo',
  ]

  dates.forEach((date, i) => {
    weight = weight - 0.12 + (rnd() * 0.5 - 0.25)
    next.days[date] = buildDay(date, plans[i], weight)
  })

  const lastDay = next.days[dates[dates.length - 1]]
  next.settings = {
    ...next.settings,
    weightKg: lastDay.weightKg ?? next.settings.weightKg,
  }

  replaceAll(next)
  return { days: dates.length, from: dates[0], to: dates[dates.length - 1] }
}
