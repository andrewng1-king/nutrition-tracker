import { dateKey, parseDateKey } from './dates'

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** Bỏ số 0 thừa: 46.5 -> "46,5", 46.0 -> "46" */
export function n(value: number, digits = 0): string {
  const r = Number(value.toFixed(digits))
  return r.toLocaleString('vi-VN', { maximumFractionDigits: digits })
}

/** Bỏ dấu để gõ "day nguc" vẫn ra "Đẩy ngực" — không ai bật bộ gõ giữa hiệp tập. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd') // đ không tách dấu khi NFD
}

/**
 * Khớp theo từng từ, không cần liền nhau: "day ngang" vẫn ra "Đẩy ngực ngang".
 * Query rỗng -> khớp tất cả.
 */
export function matchName(name: string, query: string): boolean {
  const tokens = norm(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const hay = norm(name)
  return tokens.every((t) => hay.includes(t))
}

export function weekday(key: string): string {
  return WEEKDAYS[parseDateKey(key).getDay()]
}

export function shortDate(key: string): string {
  const d = parseDateKey(key)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}`
}

export function dayLabel(key: string): string {
  const today = dateKey()
  if (key === today) return 'Hôm nay'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (key === dateKey(y)) return 'Hôm qua'
  return `${weekday(key)} ${shortDate(key)}`
}

/** N ngày gần nhất, cũ -> mới, kết thúc ở `end`. */
export function lastNDays(count: number, end: string = dateKey()): string[] {
  const base = parseDateKey(end)
  const out: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setDate(base.getDate() - i)
    out.push(dateKey(d))
  }
  return out
}

export function shiftDate(key: string, days: number): string {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}
