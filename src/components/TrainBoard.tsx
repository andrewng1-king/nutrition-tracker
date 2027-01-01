import type { VolPeriod } from '../lib/volume'
import { usePref } from '../lib/hooks'
import type { LiftMode } from '../lib/types'
import { ScoreNumber } from './Scoreboard'

export type TrainMode = LiftMode | 'run'

const MODES: [TrainMode, string][] = [
  ['gym', 'Gym'],
  ['calisthenic', 'Calisthenic'],
  ['run', 'Chạy bộ'],
]

const PERIODS: [VolPeriod, string][] = [
  ['week', 'Tuần này'],
  ['month', 'Tháng này'],
  ['all', 'Tất cả'],
]

/** Khung thời gian dùng chung cho cả ba loại: đổi sang chạy bộ vẫn đang xem đúng tháng đó. */
export const usePeriod = () => usePref<VolPeriod>('vol-period', 'week', ['week', 'month', 'all'])

/** Đổi loại tập. Là điều hướng nên dùng <nav> và aria-current. */
export function ModeTabs({
  active,
  onSelect,
}: {
  active: TrainMode
  onSelect: (mode: TrainMode) => void
}) {
  return (
    <nav className="tb-modes" aria-label="Loại bài tập">
      {MODES.map(([mode, label]) => (
        <button
          key={mode}
          aria-current={mode === active ? 'page' : undefined}
          onClick={() => onSelect(mode)}
        >
          {label}
        </button>
      ))}
    </nav>
  )
}

/** Bảng điểm của một loại tập: tổng của kỳ đang xem, và số của kỳ trước để vượt. */
export function TrainBoard({
  mode,
  title,
  value,
  unit,
  note,
  period,
  onPeriod,
}: {
  mode: TrainMode
  title: string
  value: string
  unit: string
  note: string
  /** chưa có buổi nào thì bỏ trống: không có kỳ nào để đổi */
  period?: VolPeriod
  onPeriod?: (p: VolPeriod) => void
}) {
  return (
    <section className="sb" data-tone={mode}>
      <h1 className="sb-title">{title}</h1>
      <ScoreNumber value={value} unit={unit} />
      <p className="sb-note">{note}</p>
      {period && (
        <div className="sb-week tb-periods" role="group" aria-label="Khung thời gian">
          {PERIODS.map(([p, label]) => (
            <button key={p} aria-pressed={p === period} onClick={() => onPeriod?.(p)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
