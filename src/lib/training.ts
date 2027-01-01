import { dateKey, parseDateKey } from './dates'
import { n, shortDate, weekday } from './format'
import { pctChange, periodRange, type VolPeriod } from './volume'
import type { AppData } from './types'

/** Số liệu của bảng điểm màn Bài tập: tổng kỳ này, và chữ so với kỳ trước. */

const NOW: Record<VolPeriod, string> = { week: 'tuần này', month: 'tháng này', all: '' }
const BEFORE: Record<VolPeriod, string> = { week: 'tuần trước', month: 'tháng trước', all: '' }

/** "Volume tuần này", "Volume ngực tháng này", xem tất cả thì "Tổng volume". */
export function periodTitle(what: string, period: VolPeriod): string {
  return period === 'all'
    ? `Tổng ${what[0].toLowerCase()}${what.slice(1)}`
    : `${what} ${NOW[period]}`
}

export interface PeriodScore {
  period: VolPeriod
  current: number
  /** kỳ trước, chỉ tính tới cùng thời điểm; `null` khi xem tất cả */
  previous: number | null
  /** số buổi trong kỳ đang xem */
  sessions: number
  /** ngày có buổi đầu tiên */
  first: string
  /** buổi gần nhất, để kỳ này chưa tập thì vẫn có số mà nhìn */
  last: { date: string; value: number }
  format: (v: number) => string
  /** động từ: "tập" / "chạy" */
  verb: string
}

/**
 * Câu dưới con số to. So với kỳ trước tới cùng thời điểm chứ không phải cả kỳ, và luôn
 * nêu con số của kỳ trước: đó là số phải vượt.
 */
export function periodNote(s: PeriodScore): string {
  if (s.period === 'all') {
    const d = parseDateKey(s.first)
    return `${n(s.sessions)} buổi từ tháng ${d.getMonth() + 1}/${d.getFullYear()}.`
  }
  const now = NOW[s.period]
  const before = `Cùng lúc ${BEFORE[s.period]}`
  if (s.current <= 0) {
    const none = `${now[0].toUpperCase()}${now.slice(1)} chưa ${s.verb}.`
    if (s.previous) return `${none} ${before} đã có ${s.format(s.previous)}.`
    if (s.last.value <= 0) return none
    const on = `${weekday(s.last.date)} ${shortDate(s.last.date)}`
    return `${none} Lần gần nhất ${on}: ${s.format(s.last.value)}.`
  }
  const pct = pctChange(s.current, s.previous ?? 0)
  if (pct === null) return `${n(s.sessions)} buổi. ${before} chưa ${s.verb}.`
  const r = Math.round(pct * 10) / 10
  const verdict = r === 0 ? 'đang bằng' : `đang ${r > 0 ? 'hơn' : 'kém'} ${n(Math.abs(r), 1)}%`
  return `${before} ${s.format(s.previous!)}, ${verdict}.`
}

export interface RunTotals {
  km: number
  sessions: number
}

/** Tổng km của kỳ này và của kỳ trước tới cùng thời điểm. */
export function runTotals(
  data: AppData,
  period: VolPeriod,
  today = dateKey(),
): { current: RunTotals; previous: RunTotals | null } {
  const sum = (from: string, to: string): RunTotals => {
    let km = 0
    let sessions = 0
    for (const date of Object.keys(data.days)) {
      const d = data.days[date]?.run?.distanceKm ?? 0
      if (date < from || date > to || d <= 0) continue
      km += d
      sessions += 1
    }
    return { km, sessions }
  }
  const r = periodRange(period, today)
  return { current: sum(r.from, r.to), previous: r.prev ? sum(r.prev.from, r.prev.to) : null }
}
