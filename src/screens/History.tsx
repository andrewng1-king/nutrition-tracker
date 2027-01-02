import { useMemo, useState, type CSSProperties } from 'react'
import { IconShare } from '../components/icons'
import { Roll, useOpening } from '../components/Opening'
import { BoardPick, ScoreNumber, useTone } from '../components/Scoreboard'
import { ShareStudio } from '../components/ShareStudio'
import { dateKey, parseDateKey } from '../lib/dates'
import { dayLabel, lastNDays, n, weekday } from '../lib/format'
import { calendarCells, historyDays, historyNote, type Act, type HistoryDay } from '../lib/history'
import { useData } from '../lib/hooks'
import { exerciseMap } from '../lib/storage'
import { fullDate } from '../lib/today'

type Range = '7' | '30'

const RANGES: [Range, string][] = [
  ['7', '7 ngày'],
  ['30', '30 ngày'],
]

const ACTS: [Act, string, string][] = [
  ['gym', 'Gym', 'var(--tone-gym)'],
  ['calisthenic', 'Calisthenic', 'var(--tone-calisthenic)'],
  ['run', 'Chạy bộ', 'var(--tone-run)'],
  ['walk', 'Đi bộ', 'var(--tone-rest)'],
]
const COLOR = Object.fromEntries(ACTS.map(([act, , color]) => [act, color])) as Record<Act, string>

/** Một loại thì một màu, ngày tập hai loại thì chia đôi ô. */
function fill(acts: Act[], angle: number): string | undefined {
  if (acts.length < 2) return acts[0] && COLOR[acts[0]]
  const stops = acts.map(
    (a, i) => `${COLOR[a]} ${(i / acts.length) * 100}% ${((i + 1) / acts.length) * 100}%`,
  )
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`
}

/** Màu của ô lịch phải là ảnh nền: chỉ ảnh nền mới dâng lên từ đáy ô được. */
function cellFill(acts: Act[]): string | undefined {
  return acts.length === 1
    ? `linear-gradient(${COLOR[acts[0]]}, ${COLOR[acts[0]]})`
    : fill(acts, 135)
}

/** "17 set, chạy 4,6 km, đi bộ 25 phút": những gì con số bên phải chưa nói. */
function describe(d: HistoryDay): string {
  const parts = [dayLabel(d.date)]
  if (d.sets > 0) parts.push(`${d.sets} set`)
  if (d.km > 0 && d.kg > 0) parts.push(`chạy ${n(d.km, 1)} km`)
  if (d.walkMin > 0 && d.acts[0] !== 'walk') parts.push(`đi bộ ${n(d.walkMin)} phút`)
  if (d.kcal > 0) parts.push(`${n(d.kcal)} kcal`)
  return parts.join(', ')
}

function headline(d: HistoryDay): [string, string] {
  if (d.kg > 0) return [n(d.kg), 'kg']
  if (d.km > 0) return [n(d.km, 1), 'km']
  if (d.sets > 0) return [n(d.sets), 'set']
  return [n(d.walkMin), 'phút']
}

/** Lịch sử: đã tập bao nhiêu ngày, ngày nào tập gì. Mỗi loại tập giữ đúng màu của nó. */
export function History({ onOpenDay }: { onOpenDay: (date: string) => void }) {
  const data = useData()
  const [range, setRange] = useState<Range>('7')
  const [sharing, setSharing] = useState(false)
  useTone('rest')

  const today = dateKey()
  const days = useMemo(
    () => historyDays(data, lastNDays(Number(range), today), exerciseMap(data)),
    [range, data, today],
  )
  const byDate = new Map(days.map((d) => [d.date, d]))
  const cells = calendarCells(
    days.map((d) => d.date),
    (d) => parseDateKey(d).getDay(),
  )
  // 7 ngày gần nhất bắt đầu ở thứ nào cũng được; 30 ngày thì xếp theo tuần từ thứ Hai.
  const heads =
    range === '7' ? cells.map((d) => weekday(d!)) : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
  const total = (pick: (d: HistoryDay) => number) => days.reduce((sum, d) => sum + pick(d), 0)
  const trained = days.filter((d) => d.acts.length > 0).length
  const shown = ACTS.filter(([act]) => days.some((d) => d.acts.includes(act)))
  const cal = useOpening<HTMLDivElement>('fill', '.cal-day[data-on]', { replay: range, stagger: 70 })

  return (
    <div className="today plain">
      <section className="sb" data-tone="rest">
        <h1 className="sb-title">Ngày đã tập</h1>
        <ScoreNumber key={range} value={`${trained}/${range}`} unit="ngày" />
        <p className="sb-note">{historyNote(data, Number(range), today)}</p>
        <BoardPick label="Khoảng thời gian" options={RANGES} value={range} onChange={setRange} />
      </section>

      <div className="today-body">
        <div className="cal" ref={cal} role="group" aria-label="Lịch tập">
          {heads.map((h) => (
            <span key={h} className="cal-head" aria-hidden="true">
              {h}
            </span>
          ))}
          {cells.map((date, i) => {
            const d = date && byDate.get(date)
            if (!d) return <span key={`trong-${i}`} />
            return (
              <button
                key={d.date}
                className="cal-day"
                data-on={d.acts.length > 0 || undefined}
                aria-current={d.date === today ? 'date' : undefined}
                aria-label={`${fullDate(d.date)}, ${d.title || 'không tập'}`}
                style={{ backgroundImage: cellFill(d.acts) }}
                onClick={() => onOpenDay(d.date)}
              >
                {parseDateKey(d.date).getDate()}
              </button>
            )
          })}
        </div>
        {shown.length > 0 && (
          <ul className="cal-legend">
            {shown.map(([act, label, color]) => (
              <li key={act}>
                <i style={{ background: color }} />
                {label}
              </li>
            ))}
          </ul>
        )}

        <dl className="figs" key={range}>
          <div>
            <dt>Set</dt>
            <dd>{n(total((d) => d.sets))}</dd>
          </div>
          <div>
            <dt>Tổng tạ</dt>
            <dd>
              <Roll>{n(total((d) => d.kg))}</Roll>
              <small>kg</small>
            </dd>
          </div>
          <div>
            <dt>Chạy bộ</dt>
            <dd>
              <Roll>{n(total((d) => d.km), 1)}</Roll>
              <small>km</small>
            </dd>
          </div>
        </dl>

        {trained > 0 && (
          <button className="btn full share-open" onClick={() => setSharing(true)}>
            <IconShare className="ico" />
            Chia sẻ lịch tập
          </button>
        )}

        <div className="log-head">
          <h2>Từng ngày</h2>
        </div>
        {[...days].reverse().map((d) => {
          if (d.acts.length === 0) {
            return (
              <button key={d.date} className="day-rest" onClick={() => onOpenDay(d.date)}>
                <span>{dayLabel(d.date)}</span>
                <span>{d.date === today ? 'Chưa tập' : d.runDay ? 'Không chạy' : 'Nghỉ'}</span>
              </button>
            )
          }
          const [value, unit] = headline(d)
          return (
            <button
              key={d.date}
              className="log-row day-row"
              style={{ '--mark': fill(d.acts, 180) } as CSSProperties}
              onClick={() => onOpenDay(d.date)}
            >
              <span>
                <span className="sb-ex">{d.title}</span>
                <span className="sb-sub">{describe(d)}</span>
              </span>
              <span className="log-num">
                <Roll still={unit === 'set'}>{value}</Roll>
                <small> {unit}</small>
              </span>
            </button>
          )
        })}
      </div>
      {sharing && <ShareStudio date={today} focus="month" onClose={() => setSharing(false)} />}
    </div>
  )
}
