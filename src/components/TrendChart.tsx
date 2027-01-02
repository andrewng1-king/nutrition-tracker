import { parseDateKey } from '../lib/dates'
import { shortDate } from '../lib/format'

const W = 320
const PAD = { l: 36, r: 12, t: 14, b: 24 }

/**
 * Đường theo thời gian thật (không chia đều theo buổi): nghỉ hai tuần thì thấy
 * khoảng trống hai tuần. Chạm hoặc kéo ngang trên biểu đồ để chọn điểm gần nhất.
 */
export function TrendChart({
  dates,
  values,
  pr = [],
  selected,
  onSelect,
  color,
  axis,
  label,
  height: H = 176,
}: {
  dates: string[]
  values: number[]
  /** điểm nào là kỷ lục, khoanh thêm một vòng */
  pr?: boolean[]
  selected: number
  onSelect: (i: number) => void
  color: string
  axis: (v: number) => string
  label: string
  height?: number
}) {
  const times = dates.map((d) => parseDateKey(d).getTime())
  const t0 = times[0]
  const t1 = times[times.length - 1]
  const x = (i: number) =>
    t1 === t0
      ? PAD.l + (W - PAD.l - PAD.r) / 2
      : PAD.l + ((times[i] - t0) / (t1 - t0)) * (W - PAD.l - PAD.r)

  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const pad = span > 0 ? span * 0.14 : Math.max(1, Math.abs(max) * 0.06)
  const lo = Math.max(0, min - pad)
  const hi = max + pad
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)

  // Hai mốc làm tròn ra cùng một chữ thì chỉ giữ một.
  const ticks = (span > 0 ? [min, (min + max) / 2, max] : [max]).filter(
    (t, i, all) => all.findIndex((o) => axis(o) === axis(t)) === i,
  )
  const path = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join(' ')

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    for (let i = 1; i < values.length; i++) {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    }
    onSelect(best)
  }

  return (
    <svg
      className="progress-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      onPointerDown={pick}
      onPointerMove={(e) => {
        if (e.buttons > 0) pick(e)
      }}
    >
      {ticks.map((t, i) => (
        <g key={i}>
          <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
            {axis(t)}
          </text>
        </g>
      ))}

      {selected >= 0 && (
        <line
          className="guide"
          x1={x(selected)}
          x2={x(selected)}
          y1={PAD.t - 4}
          y2={H - PAD.b}
        />
      )}

      {values.length > 1 && (
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}

      {values.map((v, i) => (
        <g key={dates[i]}>
          {pr[i] && <circle className="pr-ring" cx={x(i)} cy={y(v)} r="6.5" />}
          <circle
            cx={x(i)}
            cy={y(v)}
            r={i === selected ? 5 : 3.2}
            fill={color}
            className={i === selected ? 'dot-selected' : undefined}
          />
        </g>
      ))}

      <text x={PAD.l} y={H - 6} textAnchor="start">
        {shortDate(dates[0])}
      </text>
      {dates.length > 1 && (
        <text x={W - PAD.r} y={H - 6} textAnchor="end">
          {shortDate(dates[dates.length - 1])}
        </text>
      )}
    </svg>
  )
}
