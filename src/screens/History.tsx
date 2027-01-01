import { useMemo, useState } from 'react'
import { dayTypesFor } from '../lib/dayTypes'
import { dayLabel, lastNDays, n } from '../lib/format'
import { useData } from '../lib/hooks'
import { summarize, volumeShort } from '../lib/lift'
import { exerciseMap, getDay } from '../lib/storage'
import type { AppData, DayType } from '../lib/types'

interface DayStat {
  date: string
  types: DayType[]
  sets: number
  volume: number
  km: number
  walkMin: number
  /** kcal từ chạy và đi bộ dốc — buổi tạ không ước tính kcal */
  kcal: number
  trained: boolean
}

function buildStats(dates: string[], data: AppData): DayStat[] {
  const exById = exerciseMap(data)
  return dates.map((date) => {
    const day = getDay(date, data)
    const lifts = summarize(day.lifts ?? [], exById, data.settings.weightKg)
    const km = day.run?.distanceKm ?? 0
    const walkMin = day.walk?.minutes ?? 0
    return {
      date,
      types: dayTypesFor(date, data.settings, day),
      sets: lifts.sets,
      volume: lifts.volume,
      km,
      walkMin,
      kcal: (day.run?.burnKcal ?? 0) + (day.walk?.burnKcal ?? 0),
      trained: lifts.sets > 0 || km > 0 || walkMin > 0,
    }
  })
}

/** "19 set · 12k kg · chạy 4,6 km" — chỉ kể phần thật sự đã tập. */
function describe(s: DayStat): string {
  const parts: string[] = []
  if (s.sets > 0) parts.push(`${s.sets} set`, `${volumeShort(s.volume)} kg`)
  if (s.km > 0) parts.push(`chạy ${n(s.km, 1)} km`)
  if (s.walkMin > 0) parts.push(`đi bộ ${n(s.walkMin)} phút`)
  return parts.join(' · ')
}

export function History({ onOpenDay }: { onOpenDay: (date: string) => void }) {
  const data = useData()
  const [range, setRange] = useState<7 | 30>(7)

  const stats = useMemo(() => buildStats(lastNDays(range), data), [range, data])
  const total = (pick: (s: DayStat) => number) => stats.reduce((sum, s) => sum + pick(s), 0)

  return (
    <div className="screen">
      <h1 className="h1">Lịch sử</h1>

      <div className="seg">
        <button aria-pressed={range === 7} onClick={() => setRange(7)}>
          7 ngày
        </button>
        <button aria-pressed={range === 30} onClick={() => setRange(30)}>
          30 ngày
        </button>
      </div>

      <div className="card">
        <div className="grid4" style={{ textAlign: 'center' }}>
          <Metric label="ngày tập" value={`${stats.filter((s) => s.trained).length}/${range}`} />
          <Metric label="set" value={n(total((s) => s.sets))} />
          <Metric label="kg volume" value={volumeShort(total((s) => s.volume))} />
          <Metric label="km chạy" value={n(total((s) => s.km), 1)} />
        </div>
      </div>

      <section className="card">
        <h2 className="h2" style={{ marginBottom: 6 }}>
          Từng ngày
        </h2>
        <div className="list">
          {[...stats].reverse().map((s) => (
            <button key={s.date} className="entry" onClick={() => onOpenDay(s.date)}>
              <span className="grow">
                <span className="row" style={{ gap: 6 }}>
                  <span>{dayLabel(s.date)}</span>
                  {s.types.includes('run') && <span className="badge run">chạy</span>}
                  {s.types.includes('lift') && <span className="badge good">tạ</span>}
                  {s.types.includes('rest') && <span className="badge est">nghỉ</span>}
                </span>
                <span className="dim num">{s.trained ? describe(s) : 'chưa log buổi tập'}</span>
              </span>
              {s.kcal > 0 && (
                <span className="entry-kcal">
                  {n(s.kcal)} <span className="dim">kcal</span>
                </span>
              )}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="num" style={{ fontSize: 20, fontWeight: 700 }}>
        {value}
      </div>
      <div className="dim">{label}</div>
    </div>
  )
}
