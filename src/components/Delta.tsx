import { n } from '../lib/format'
import { Roll } from './Opening'

/**
 * % thay đổi: ▲ xanh khi tăng, ▼ vàng khi giảm, trắng khi đứng yên. Làm tròn một
 * chữ số — +0,04% đọc là đứng yên chứ không phải "tăng". `roll`: số quay lúc mở màn.
 */
export function Delta({
  pct,
  suffix,
  roll = false,
}: {
  pct: number | null
  suffix?: string
  roll?: boolean
}) {
  if (pct === null) {
    return <span className="delta num" data-tone="none">—</span>
  }
  const r = Math.round(pct * 10) / 10
  const tone = r > 0 ? 'up' : r < 0 ? 'down' : 'flat'
  return (
    <span className="delta num" data-tone={tone}>
      {r > 0 ? '▲ ' : r < 0 ? '▼ ' : ''}
      <Roll still={!roll}>{n(Math.abs(r), 1)}</Roll>%
      {suffix && <small> {suffix}</small>}
    </span>
  )
}
