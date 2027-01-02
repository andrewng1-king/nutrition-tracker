import { dayTypesFor } from './dayTypes'
import { lastNDays, n, shiftDate } from './format'
import { summarize } from './lift'
import { isTrained, workoutName } from './today'
import type { AppData, Exercise } from './types'

/** Loại việc đã tập trong ngày, theo đúng thứ tự tô màu. Đi bộ chỉ kể khi ngày đó không tập gì khác. */
export type Act = 'gym' | 'calisthenic' | 'run' | 'walk'

export interface HistoryDay {
  date: string
  acts: Act[]
  /** "Lưng & tay trước, chạy bộ"; ngày không tập thì "" */
  title: string
  sets: number
  kg: number
  km: number
  walkMin: number
  /** kcal từ chạy và đi bộ dốc; buổi tạ không ước tính kcal */
  kcal: number
  /** ngày xếp lịch chạy, để phân biệt bỏ buổi với nghỉ */
  runDay: boolean
}

export function historyDays(
  data: AppData,
  dates: string[],
  exById: Map<string, Exercise>,
): HistoryDay[] {
  return dates.map((date) => {
    const day = data.days[date]
    const lifts = day?.lifts ?? []
    const gym = lifts.filter((e) => exById.get(e.exerciseId)?.mode !== 'calisthenic')
    const total = summarize(lifts, exById, data.settings.weightKg)
    const km = day?.run?.distanceKm ?? 0
    const walkMin = day?.walk?.minutes ?? 0

    const acts: Act[] = []
    const names: string[] = []
    if (gym.length > 0) {
      acts.push('gym')
      names.push(workoutName(data, 'gym', gym, exById))
    }
    if (lifts.length > gym.length) {
      acts.push('calisthenic')
      names.push('Calisthenic')
    }
    if (km > 0) {
      acts.push('run')
      names.push('Chạy bộ')
    }
    if (acts.length === 0 && walkMin > 0) {
      acts.push('walk')
      names.push('Đi bộ dốc')
    }

    return {
      date,
      acts,
      title: names.map((s, i) => (i === 0 ? s : s[0].toLowerCase() + s.slice(1))).join(', '),
      sets: total.sets,
      kg: Math.round(total.volume),
      km,
      walkMin,
      kcal: (day?.run?.burnKcal ?? 0) + (day?.walk?.burnKcal ?? 0),
      runDay: dayTypesFor(date, data.settings, day).includes('run'),
    }
  })
}

/** So số ngày tập với đúng ngần ấy ngày ngay trước đó. */
export function historyNote(data: AppData, range: number, today: string): string {
  const trained = (end: string) =>
    lastNDays(range, end).filter((d) => isTrained(data.days[d])).length
  const start = shiftDate(today, -range)
  const now = trained(today)
  const before = trained(start)
  const older = Object.keys(data.days).some((d) => d <= start && isTrained(data.days[d]))
  if (!older) {
    return now > 0
      ? `Chưa có ${range} ngày trước đó để so.`
      : 'Tập buổi đầu tiên là có ở đây để xem lại.'
  }
  const was = before > 0 ? `tập ${n(before)} ngày` : 'không tập ngày nào'
  const diff = now - before
  const verdict =
    diff === 0 ? 'đang bằng' : `đang ${diff > 0 ? 'hơn' : 'kém'} ${n(Math.abs(diff))}`
  return `${range} ngày trước đó ${was}, ${verdict}.`
}

/**
 * Lịch theo tuần, bắt đầu từ thứ Hai: ô trống ở đầu để ngày rơi đúng cột thứ của nó.
 * Khung 7 ngày là một hàng, hôm nay luôn nằm cuối.
 */
export function calendarCells(dates: string[], weekdayOf: (d: string) => number): (string | null)[] {
  if (dates.length <= 7) return dates
  return [...Array<null>((weekdayOf(dates[0]) + 6) % 7).fill(null), ...dates]
}
