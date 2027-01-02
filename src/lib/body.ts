import { lastNDays, n, shortDate } from './format'
import type { AppData } from './types'

export type Measure = 'waistCm' | 'weightKg'

export interface MeasurePoint {
  date: string
  value: number
}

const read = (data: AppData, field: Measure, date: string): MeasurePoint | undefined => {
  const value = data.days[date]?.[field]
  return typeof value === 'number' && value > 0 ? { date, value } : undefined
}

/** Các lần đo trong `days` ngày gần nhất, cũ trước. */
export function measures(
  data: AppData,
  field: Measure,
  days: number,
  today: string,
): MeasurePoint[] {
  return lastNDays(days, today).flatMap((d) => read(data, field, d) ?? [])
}

/** Lần đo gần nhất, dù đã lâu. `before`: chỉ tính các ngày trước ngày đó. */
export function lastMeasure(
  data: AppData,
  field: Measure,
  before = '9999',
): MeasurePoint | undefined {
  const date = Object.keys(data.days)
    .filter((d) => d < before && read(data, field, d))
    .sort()
    .pop()
  return date ? read(data, field, date) : undefined
}

/** Câu dưới con số: đổi bao nhiêu trong khung đang xem. */
export function measureNote(
  points: MeasurePoint[],
  last: MeasurePoint,
  unit: string,
): string {
  const first = points[0]
  const latest = points[points.length - 1]
  if (!first) return `Lần đo gần nhất là ${shortDate(last.date)}. Hôm nay đo lại.`
  if (first === latest) return `Đo ngày ${shortDate(first.date)}. Đo thêm lần nữa để thấy thay đổi.`
  const diff = Number((latest.value - first.value).toFixed(1))
  if (diff === 0) return `Bằng lúc ${shortDate(first.date)}.`
  return `${diff > 0 ? 'Tăng' : 'Giảm'} ${n(Math.abs(diff), 1)} ${unit} từ ${shortDate(first.date)}.`
}
