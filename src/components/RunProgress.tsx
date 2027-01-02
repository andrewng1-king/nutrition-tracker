import { useMemo, useState } from 'react'
import { dateKey } from '../lib/dates'
import { dayLabel, n, shortDate } from '../lib/format'
import { useData } from '../lib/hooks'
import { formatDuration, formatPace, paceSecPerKm } from '../lib/run'
import { recentRuns, type PastRun } from '../lib/today'
import { periodNote, periodTitle, runTotals } from '../lib/training'
import { CountUp, Roll, useOpening } from './Opening'
import { RunSheet } from './RunSheet'
import { ScoreFoot } from './Scoreboard'
import { TrainBoard, usePeriod } from './TrainBoard'

interface RunPoint extends PastRun {
  paceSec: number
}

const PAGE = 6
/** dấu cách không ngắt dòng, số không rời khỏi đơn vị */
const km = (v: number) => `${n(v, 1)}\u00a0km`

/** Bảng điểm, xu hướng và từng buổi chạy. Bấm một buổi để mở đúng ngày đó ở tab Hôm nay. */
export function RunProgress({ onOpenDay }: { onOpenDay: (date: string) => void }) {
  const data = useData()
  const today = dateKey()
  // mới nhất trước
  const runs = useMemo<RunPoint[]>(
    () => recentRuns(data, today, Infinity).map((r) => ({ ...r, paceSec: paceSecPerKm(r.run) })),
    [data, today],
  )
  const [period, setPeriod] = usePeriod()
  const [limit, setLimit] = useState(PAGE)
  const [logging, setLogging] = useState(false)

  const foot = (
    <>
      <ScoreFoot>
        {runs[0]?.date === today ? (
          <button className="sb-btn main" onClick={() => setLogging(true)}>
            Xem buổi hôm nay
          </button>
        ) : (
          <button className="sb-btn main" data-tone="run" onClick={() => setLogging(true)}>
            Nhập buổi chạy
          </button>
        )}
      </ScoreFoot>
      {logging && <RunSheet date={today} onClose={() => setLogging(false)} />}
    </>
  )

  if (runs.length === 0) {
    return (
      <>
        <TrainBoard
          mode="run"
          title="Chưa có buổi chạy nào"
          value="0"
          unit="km"
          note="Chạy buổi đầu tiên để đặt mốc."
        />
        <div className="today-body">
          <p className="today-hint">
            Nhập quãng đường và thời gian, hoặc nạp file GPX / TCX từ đồng hồ.
          </p>
        </div>
        {foot}
      </>
    )
  }

  const { current, previous } = runTotals(data, period, today)
  const totalKcal = runs.reduce((sum, p) => sum + (p.run.burnKcal ?? 0), 0)
  // Pace chỉ có nghĩa khi buổi chạy có bấm giờ, buổi nhập tay thiếu giờ bị loại.
  const timed = runs.filter((p) => p.paceSec > 0)
  const bestPace = timed.length > 0 ? Math.min(...timed.map((p) => p.paceSec)) : 0

  return (
    <>
      <TrainBoard
        mode="run"
        title={periodTitle('Quãng đường', period)}
        value={n(current.km, 1)}
        unit="km"
        note={periodNote({
          period,
          current: current.km,
          previous: previous?.km ?? null,
          sessions: current.sessions,
          first: runs[runs.length - 1].date,
          last: { date: runs[0].date, value: runs[0].run.distanceKm },
          format: km,
          verb: 'chạy',
        })}
        period={period}
        onPeriod={setPeriod}
      />

      <div className="today-body">
        <Trend points={[...runs].reverse()} />

        <dl className="bests">
          <div>
            <dt>Pace tốt nhất</dt>
            <dd>
              <Roll>{bestPace > 0 ? formatPace(bestPace) : '–'}</Roll>
            </dd>
          </div>
          <div>
            <dt>Dài nhất</dt>
            <dd>
              <Roll>{n(Math.max(...runs.map((p) => p.run.distanceKm)), 1)}</Roll>
              <small> km</small>
            </dd>
          </div>
          {totalKcal > 0 && (
            <div>
              <dt>Đã đốt</dt>
              <dd>
                <Roll>{n(totalKcal)}</Roll>
                <small> kcal</small>
              </dd>
            </div>
          )}
        </dl>

        <section>
          <div className="log-head">
            <h2>Các buổi đã chạy</h2>
            <span>
              <Roll>{`${runs.length} buổi`}</Roll>
            </span>
          </div>
          {runs.slice(0, limit).map(({ date, run, paceSec }) => (
            <button key={date} className="log-row" onClick={() => onOpenDay(date)}>
              <span>
                <span className="sb-ex">{dayLabel(date)}</span>
                <span className="sb-sub">
                  {run.durationSec > 0 ? formatDuration(run.durationSec) : 'Chưa có giờ'}
                  {run.burnKcal ? `, ${n(run.burnKcal)} kcal` : ''}
                </span>
              </span>
              {paceSec > 0 && (
                <span className="log-num quiet">
                  <Roll>{formatPace(paceSec)}</Roll>
                  <small> /km</small>
                </span>
              )}
              <span className="log-num run-km">
                <Roll>{n(run.distanceKm, 2)}</Roll>
                <small> km</small>
              </span>
            </button>
          ))}
          {runs.length > limit && (
            <button className="log-more" onClick={() => setLimit((l) => l + PAGE * 2)}>
              Xem thêm {Math.min(PAGE * 2, runs.length - limit)} buổi
            </button>
          )}
        </section>
      </div>
      {foot}
    </>
  )
}

const W = 320
const H = 120
const PAD = { x: 8, top: 24, bottom: 10 }

/** Đường xu hướng qua mọi buổi chạy, cũ sang mới. Đường đi lên luôn là tiến bộ. */
function Trend({ points }: { points: RunPoint[] }) {
  const [metric, setMetric] = useState<'pace' | 'distance'>('pace')
  const series = metric === 'pace' ? points.filter((p) => p.paceSec > 0) : points
  const value = (p: RunPoint) => (metric === 'pace' ? p.paceSec : p.run.distanceKm)
  const fmt = (v: number) => (metric === 'pace' ? formatPace(v) : n(v, 1))
  const line = useOpening<HTMLDivElement>('draw', 'svg', { replay: metric })

  const body = () => {
    if (series.length < 2) {
      return (
        <p className="today-hint">
          Cần ít nhất 2 buổi {metric === 'pace' ? 'có bấm giờ ' : ''}để vẽ xu hướng.
        </p>
      )
    }

    const values = series.map(value)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const span = max - min || 1
    // Pace thấp = nhanh, nên lật trục để đường đi lên luôn nghĩa là tiến bộ.
    const norm = (v: number) => (metric === 'pace' ? (max - v) / span : (v - min) / span)
    const x = (i: number) => PAD.x + (i / (values.length - 1)) * (W - 2 * PAD.x)
    const y = (v: number) => PAD.top + (1 - norm(v)) * (H - PAD.top - PAD.bottom)
    const end = values.length - 1
    // Ghi số ở buổi tốt nhất và buổi cuối; hai buổi sát nhau thì chỉ ghi buổi cuối.
    const best = values.lastIndexOf(metric === 'pace' ? min : max)
    const marks = x(end) - x(best) < 44 ? [end] : [best, end]

    return (
      <div className="vol-lines" ref={line}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${metric === 'pace' ? 'Pace' : 'Quãng đường'}: ${fmt(min)} đến ${fmt(max)} qua ${series.length} buổi. Đường đi lên là tiến bộ.`}
        >
          <line x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} stroke="var(--hair)" />
          <polyline
            points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}
            fill="none"
            stroke="var(--tone)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {marks.map((i) => (
            <g key={`${metric}-${i}`}>
              <circle cx={x(i)} cy={y(values[i])} r="4" fill="var(--tone)" />
              <text
                x={i === 0 ? 0 : i === end ? W : x(i)}
                y={y(values[i]) - 10}
                textAnchor={i === 0 ? 'start' : i === end ? 'end' : 'middle'}
              >
                <CountUp>{fmt(values[i])}</CountUp>
              </text>
            </g>
          ))}
        </svg>
        <div className="vol-ends">
          <span>{shortDate(series[0].date)}</span>
          <span>Đi lên là tiến bộ</span>
          <span>{shortDate(series[end].date)}</span>
        </div>
      </div>
    )
  }

  return (
    <section className="vol" aria-label="Xu hướng">
      <div className="pick" role="group" aria-label="Xem theo">
        <button aria-pressed={metric === 'pace'} onClick={() => setMetric('pace')}>
          Pace
        </button>
        <button aria-pressed={metric === 'distance'} onClick={() => setMetric('distance')}>
          Quãng đường
        </button>
      </div>
      {body()}
    </section>
  )
}
