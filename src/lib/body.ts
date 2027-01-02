import type { AppData } from './types'

/** Lần đo vòng eo gần nhất, dù đã lâu. `before`: chỉ tính các ngày trước ngày đó. */
export function lastWaist(data: AppData, before = '9999'): number | undefined {
  const date = Object.keys(data.days)
    .filter((d) => d < before && (data.days[d].waistCm ?? 0) > 0)
    .sort()
    .pop()
  return date ? data.days[date].waistCm : undefined
}
