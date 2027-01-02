import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { dateKey } from '../lib/dates'
import { n } from '../lib/format'
import { useData, usePref } from '../lib/hooks'
import { liftDates, summarize, volumeShort } from '../lib/lift'
import {
  GROUP_COLOR,
  LIFT_GROUPS,
  LIFT_GROUP_LABELS,
  LIFT_SUBS,
  allKey,
  subColor,
  subKeyLabel,
  type SubKey,
} from '../lib/muscles'
import { exerciseMap } from '../lib/storage'
import { periodNote, periodTitle } from '../lib/training'
import type { LiftGroup, LiftMode } from '../lib/types'
import {
  pctChange,
  periodRange,
  periodTotals,
  volumeBuckets,
  type VolBucket,
  type VolPeriod,
  type VolumeAcc,
} from '../lib/volume'
import { Delta } from './Delta'
import { IconChartBar, IconChartCompare, IconChartLine } from './icons'
import { CountUp, Roll, useOpening } from './Opening'
import { TrainBoard, usePeriod } from './TrainBoard'

/**
 * Bảng điểm và biểu đồ của gym / calisthenic. Con số to là volume của kỳ đang xem; mở
 * riêng một nhóm cơ thì là volume của nhóm đó. Tiến bộ từng bài nằm ở con số % trong
 * danh sách bài (ProgressSheet). `children` là phần còn lại của màn, nằm dưới biểu đồ.
 */
export function Strength({ mode, children }: { mode: LiftMode; children?: ReactNode }) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])
  const dates = useMemo(() => liftDates(data, mode, exById), [data, mode, exById])

  if (dates.length === 0) {
    return (
      <>
        <TrainBoard
          mode={mode}
          title={mode === 'gym' ? 'Chưa có buổi gym nào' : 'Chưa có buổi calisthenic nào'}
          value="0"
          unit="kg"
          note="Tập buổi đầu tiên để đặt mốc."
        />
        <div className="today-body">
          <p className="today-hint">
            Tập xong là có ở đây: volume từng tuần, nhóm cơ nào được tập nhiều, và từng buổi để
            xem lại.
          </p>
          {children}
        </div>
      </>
    )
  }

  return (
    <Volume mode={mode} dates={dates}>
      {children}
    </Volume>
  )
}

type ChartKind = 'bar' | 'line' | 'compare'
type View = 'total' | 'group'

const CHARTS: [ChartKind, string, typeof IconChartBar][] = [
  ['bar', 'Biểu đồ cột', IconChartBar],
  ['line', 'Biểu đồ đường', IconChartLine],
  ['compare', 'So với kỳ trước', IconChartCompare],
]

const PREV_LABEL: Record<VolPeriod, string> = {
  week: 'tuần trước',
  month: 'tháng trước',
  all: '',
}

const EMPTY: Record<VolPeriod, string> = {
  week: 'Tuần này và tuần trước chưa có buổi nào.',
  month: 'Bấm Tất cả để so các tháng với nhau.',
  all: 'Chưa có buổi nào.',
}

interface Series {
  key: string
  label: string
  color: string
  value: (a: VolumeAcc) => number
  /** chuỗi của một nhóm cơ chính — bấm vào để xem riêng nhóm đó */
  group?: LiftGroup
}

/** Tổng = một chuỗi theo màu của loại tập; nhóm cơ = mỗi nhóm một màu; đang mở một nhóm = các phần của nó. */
function seriesFor(view: View, focus: LiftGroup | null): Series[] {
  if (view === 'total') {
    return [{ key: 'total', label: 'Tổng', color: 'var(--tone)', value: (a) => a.total }]
  }
  if (!focus) {
    return LIFT_GROUPS.map((g) => ({
      key: g,
      label: LIFT_GROUP_LABELS[g],
      color: GROUP_COLOR[g],
      value: (a) => a.byGroup[g],
      group: g,
    }))
  }
  const keys: SubKey[] = [...LIFT_SUBS[focus], allKey(focus)]
  return keys.map((key) => ({
    key,
    label: subKeyLabel(key),
    color: subColor(focus, key),
    value: (a) => a.bySub[key] ?? 0,
  }))
}

function Volume({
  mode,
  dates,
  children,
}: {
  mode: LiftMode
  dates: string[]
  children?: ReactNode
}) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])
  const bodyKg = data.settings.weightKg
  const [chart, setChart] = usePref<ChartKind>('vol-chart', 'bar', ['bar', 'line', 'compare'])
  const [period, setPeriod] = usePeriod()
  const [view, setView] = usePref<View>('vol-view', 'total', ['total', 'group'])
  // Bấm một nhóm (ở chú thích hoặc dòng so sánh) để xem riêng nhóm đó theo từng phần.
  const [focus, setFocus] = useState<LiftGroup | null>(null)

  const buckets = useMemo(
    () => volumeBuckets(data, period, exById, { mode, bodyKg }),
    [data, period, exById, mode, bodyKg],
  )
  const totals = useMemo(
    () => periodTotals(data, period, exById, { mode, bodyKg }),
    [data, period, exById, mode, bodyKg],
  )

  const activeFocus = view === 'group' ? focus : null
  const series = seriesFor(view, activeFocus)
  const totalOf = (a: VolumeAcc) => (activeFocus ? a.byGroup[activeFocus] : a.total)
  const current = totalOf(totals.current)
  const previous = totals.previous ? totalOf(totals.previous) : null
  const shown = series
    .filter((s) => s.value(totals.current) > 0 || buckets.some((b) => s.value(b) > 0))
    .sort((a, b) => b.value(totals.current) - a.value(totals.current))
  const empty =
    chart === 'compare'
      ? current === 0 && !previous
      : buckets.every((b) => totalOf(b) === 0)

  // Đang mở riêng một nhóm thì chỉ đếm các buổi có tập nhóm đó.
  const today = dateKey()
  const counted = (date: string) =>
    (data.days[date]?.lifts ?? []).filter((e) => {
      const ex = exById.get(e.exerciseId)
      return ex?.mode === mode && (!activeFocus || ex.group === activeFocus)
    })
  const own = dates.filter((d) => d <= today && counted(d).length > 0)
  const { from } = periodRange(period, today)
  const lastDate = own[own.length - 1] ?? today

  return (
    <>
      <TrainBoard
        mode={mode}
        title={periodTitle(
          activeFocus ? `Volume ${LIFT_GROUP_LABELS[activeFocus].toLowerCase()}` : 'Volume',
          period,
        )}
        value={n(current)}
        unit="kg"
        note={periodNote({
          period,
          current,
          previous,
          sessions: own.filter((d) => d >= from).length,
          first: own[0] ?? today,
          last: { date: lastDate, value: summarize(counted(lastDate), exById, bodyKg).volume },
          // dấu cách không ngắt dòng, số không rời khỏi đơn vị
          format: (v) => `${n(v)}\u00a0kg`,
          verb: 'tập',
        })}
        period={period}
        onPeriod={setPeriod}
      />

      <div className="today-body">
        <section className="vol" aria-label="Biểu đồ volume">
          <div className="between">
            <div className="pick" role="group" aria-label="Chia theo">
              <button aria-pressed={view === 'total'} onClick={() => setView('total')}>
                Tổng
              </button>
              <button aria-pressed={view === 'group'} onClick={() => setView('group')}>
                Nhóm cơ
              </button>
            </div>
            <div className="pick icons" role="group" aria-label="Kiểu biểu đồ">
              {CHARTS.map(([kind, label, Icon]) => (
                <button
                  key={kind}
                  aria-label={label}
                  aria-pressed={chart === kind}
                  onClick={() => setChart(kind)}
                >
                  <Icon className="ico" />
                </button>
              ))}
            </div>
          </div>

          {empty ? (
            <p className="today-hint">{EMPTY[period]}</p>
          ) : chart === 'bar' ? (
            <Bars key={period} buckets={buckets} series={series} totalOf={totalOf} />
          ) : chart === 'line' ? (
            <Lines key={period} buckets={buckets} series={shown} />
          ) : (
            <Compare
              key={period}
              series={series}
              current={totals.current}
              previous={totals.previous}
              period={period}
              onPick={view === 'group' && !activeFocus ? setFocus : undefined}
            />
          )}

          {!empty && chart !== 'compare' && period === 'week' && buckets.some((b) => b.ghost) && (
            <p className="vol-note">Phần mờ là tuần trước.</p>
          )}

          {view === 'group' && (activeFocus || chart !== 'compare') && (
            <div className="legend">
              {activeFocus && (
                <button className="legend-tag back" onClick={() => setFocus(null)}>
                  ‹ Tất cả nhóm
                </button>
              )}
              {chart !== 'compare' &&
                shown.map((s) => {
                  const share = current > 0 ? (s.value(totals.current) / current) * 100 : 0
                  const body = (
                    <>
                      <i className="swatch" style={{ background: s.color }} />
                      {s.label}
                      <b>
                        <Roll>{`${n(share)}%`}</Roll>
                      </b>
                    </>
                  )
                  return s.group ? (
                    <button
                      key={s.key}
                      className="legend-tag"
                      onClick={() => setFocus(s.group!)}
                      aria-label={`Xem riêng ${s.label}, chiếm ${n(share)}% volume`}
                    >
                      {body}
                    </button>
                  ) : (
                    <span key={s.key} className="legend-tag">
                      {body}
                    </span>
                  )
                })}
            </div>
          )}
        </section>
        {children}
      </div>
    </>
  )
}

/** Cột chồng: mỗi cột một buổi / tuần / tháng, cao nhất = kỳ nặng nhất. */
function Bars({
  buckets,
  series,
  totalOf,
}: {
  buckets: VolBucket[]
  series: Series[]
  totalOf: (a: VolumeAcc) => number
}) {
  const max = Math.max(...buckets.map(totalOf), 1)
  const firstCurrent = buckets.findIndex((b) => !b.ghost)
  // Nhiều cột hơn bề ngang thì biểu đồ cuộn ngang — mở ra phải thấy kỳ mới nhất.
  const scroller = useOpening<HTMLDivElement>('rise', '.vol-bar')
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [buckets, scroller])
  return (
    <div className="vol-chart" ref={scroller}>
      {buckets.map((b, i) => (
        <Fragment key={b.key}>
          {i === firstCurrent && i > 0 && <span className="vol-split" aria-hidden="true" />}
          <div className="vol-col" data-ghost={b.ghost || undefined}>
            <div className="vol-plot">
              <span className="bar-val">
                <Roll>{totalOf(b) > 0 ? volumeShort(totalOf(b)) : ''}</Roll>
              </span>
              <div className="vol-bar" style={{ '--h': totalOf(b) / max } as CSSProperties}>
                {series.map((s) =>
                  s.value(b) > 0 ? (
                    <i key={s.key} style={{ flexGrow: s.value(b), background: s.color }} />
                  ) : null,
                )}
              </div>
            </div>
            <span className="bar-day">{b.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  )
}

const LW = 320
const LH = 140
/** nhiều điểm hơn chừng này thì chỉ ghi số ở điểm cao nhất và điểm cuối */
const ALL_LABELS = 7

/**
 * Đường xu hướng, mỗi chuỗi một đường. Phần tuần trước vẽ nét đứt, mờ. SVG giữ
 * đúng tỉ lệ (không kéo giãn) nên điểm nằm giữa đúng cột nhãn bên dưới.
 */
function Lines({ buckets, series }: { buckets: VolBucket[]; series: Series[] }) {
  const lines = useOpening<HTMLDivElement>('draw', 'svg')
  const count = buckets.length
  const max = Math.max(...series.flatMap((s) => buckets.map((b) => s.value(b))), 1)
  const x = (i: number) => (i + 0.5) * (LW / count)
  const y = (v: number) => 24 + (1 - v / max) * (LH - 44)
  const firstCurrent = buckets.findIndex((b) => !b.ghost)
  const split = firstCurrent < 0 ? count - 1 : firstCurrent
  // Một đường thì ghi số ngay trên điểm; nhiều đường mà ghi hết là chữ đè lên nhau.
  const solo = series.length === 1 ? series[0] : null
  // Điểm trũng thì số nằm dưới, để trên là đường chạy xuyên qua chữ.
  const dip = (i: number) => {
    const at = (j: number) => (buckets[j] ? solo!.value(buckets[j]) : Infinity)
    return i > 0 && i < count - 1 && at(i) < at(i - 1) && at(i) < at(i + 1)
  }
  const labelled = (v: number, i: number) =>
    v > 0 && (count <= ALL_LABELS || i === count - 1 || v === max)

  return (
    <div className="vol-lines" ref={lines}>
      <svg viewBox={`0 0 ${LW} ${LH}`} role="img" aria-label="Biểu đồ đường volume">
        <line x1="0" y1={LH - 0.5} x2={LW} y2={LH - 0.5} stroke="var(--hair)" />
        {series.map((s) => {
          const pts = buckets.map((b, i) => `${x(i).toFixed(1)},${y(s.value(b)).toFixed(1)}`)
          return (
            <g key={s.key} stroke={s.color} fill={s.color}>
              {split > 0 && (
                <polyline
                  points={pts.slice(0, split + 1).join(' ')}
                  fill="none"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  opacity="0.4"
                />
              )}
              {firstCurrent >= 0 && (
                <polyline
                  points={pts.slice(firstCurrent).join(' ')}
                  fill="none"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {buckets.map((b, i) => (
                <circle
                  key={b.key}
                  cx={x(i)}
                  cy={y(s.value(b))}
                  r={i === count - 1 ? 3.6 : 2.6}
                  stroke="none"
                  opacity={b.ghost ? 0.4 : 1}
                />
              ))}
            </g>
          )
        })}
        {solo &&
          buckets.map((b, i) =>
            labelled(solo.value(b), i) ? (
              <text
                key={b.key}
                x={x(i)}
                y={y(solo.value(b)) + (dip(i) ? 19 : -9)}
                textAnchor="middle"
                data-ghost={b.ghost || undefined}
              >
                <CountUp>{volumeShort(solo.value(b))}</CountUp>
              </text>
            ) : null,
          )}
      </svg>
      <div className="vol-xlabels">
        {buckets.map((b) => (
          <span key={b.key} data-ghost={b.ghost || undefined}>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Mỗi nhóm một dòng: thanh đậm là kỳ này, thanh mờ là kỳ trước tới cùng thời
 * điểm. All time không có kỳ trước — thay bằng % nhóm đó chiếm trong tổng.
 */
function Compare({
  series,
  current,
  previous,
  period,
  onPick,
}: {
  series: Series[]
  current: VolumeAcc
  previous: VolumeAcc | null
  period: VolPeriod
  onPick?: (g: LiftGroup) => void
}) {
  const bars = useOpening<HTMLDivElement>('stretch', '.cmp-bars i')
  const rows = series
    .map((s) => ({ s, cur: s.value(current), prev: previous ? s.value(previous) : null }))
    .filter((r) => r.cur > 0 || (r.prev ?? 0) > 0)
    .sort((a, b) => b.cur - a.cur || (b.prev ?? 0) - (a.prev ?? 0))
  const max = Math.max(...rows.flatMap((r) => [r.cur, r.prev ?? 0]), 1)
  const sum = rows.reduce((t, r) => t + r.cur, 0)

  return (
    <div className="cmp-chart" ref={bars}>
      {rows.map(({ s, cur, prev }) => {
        const inner = (
          <>
            <span className="cmp-label">
              <i className="swatch" style={{ background: s.color }} />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="cmp-bars">
              {cur > 0 && <i style={{ width: `${(cur / max) * 100}%`, background: s.color }} />}
              {prev !== null && prev > 0 && (
                <i className="prev" style={{ width: `${(prev / max) * 100}%`, background: s.color }} />
              )}
            </span>
            <span className="cmp-val">
              <span className="num">
                <Roll>{volumeShort(cur)}</Roll>
              </span>
              {prev !== null ? (
                <Delta pct={pctChange(cur, prev)} roll />
              ) : (
                <span className="cmp-share">
                  <Roll>{`${n(sum > 0 ? (cur / sum) * 100 : 0)}%`}</Roll>
                </span>
              )}
            </span>
          </>
        )
        return onPick && s.group ? (
          <button key={s.key} className="cmp-row" onClick={() => onPick(s.group!)}>
            {inner}
          </button>
        ) : (
          <div key={s.key} className="cmp-row">
            {inner}
          </div>
        )
      })}
      {previous && (
        <p className="vol-note">Thanh mờ là {PREV_LABEL[period]}, tính tới cùng thời điểm.</p>
      )}
    </div>
  )
}
