import { Fragment, useMemo, useState } from 'react'
import { DayTypeBar } from '../components/DayTypeBar'
import { IconChevron, IconTurbo, IconWalk } from '../components/icons'
import { RunSheet } from '../components/RunSheet'
import { dateKey } from '../lib/dates'
import { dayTypesFor } from '../lib/dayTypes'
import { dayLabel, n, shiftDate, shortDate, weekday } from '../lib/format'
import { useData } from '../lib/hooks'
import { entryVolume, shortSet, summarize, volumeShort } from '../lib/lift'
import { sessionLabel } from '../lib/muscles'
import { formatDuration, formatPace, paceSecPerKm } from '../lib/run'
import { exerciseMap, getDay, setTurbo } from '../lib/storage'
import type { Exercise, LiftEntry } from '../lib/types'
import { walkLabel } from '../lib/walk'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const data = useData()
  const [running, setRunning] = useState(false)

  const day = getDay(date, data)
  const types = dayTypesFor(date, data.settings, day)
  const runDay = types.includes('run')
  const liftDay = types.includes('lift')
  const exById = useMemo(() => exerciseMap(data), [data])
  const lifts = day.lifts ?? []
  // Turbo = ngày chạy có kèm buổi thể trọng. Ngày Turbo không xếp thêm buổi tạ
  // phòng gym, nên "tạ" và "calisthenic" không bao giờ cùng bật.
  const turbo = runDay && Boolean(day.turbo)
  const gymLifts = lifts.filter((e) => exById.get(e.exerciseId)?.mode === 'gym')
  const calLifts = lifts.filter((e) => exById.get(e.exerciseId)?.mode === 'calisthenic')
  const gymLabel = sessionLabel(gymLifts, exById)
  /* Ba loại buổi tập luôn hiện đủ, nhưng loại đã chọn cho ngày này được xếp lên
     trước: mở màn hình ra là thấy ngay buổi phải nhập, không phải lướt qua hai
     thẻ mờ. Loại không chọn vẫn nằm dưới ở dạng khoá, không biến mất. */
  const sessions: { key: string; active: boolean; node: React.ReactNode }[] = [
    {
      key: 'run',
      active: runDay,
      node: (
        <SessionCard active={runDay} turbo={turbo}>
          <div className="between" style={{ marginBottom: 10 }}>
            <h2 className="h2">Buổi chạy</h2>
            {runDay ? (
              <button className="btn sm" onClick={() => setRunning(true)}>
                {day.run ? 'Xem kết quả' : 'Nhập số liệu'}
              </button>
            ) : (
              <span className="dim">không chọn</span>
            )}
          </div>
          {day.run ? (
            <div className="grid4" style={{ textAlign: 'center' }}>
              <Stat label="km" value={n(day.run.distanceKm, 2)} />
              <Stat label="pace" value={formatPace(paceSecPerKm(day.run))} />
              <Stat
                label="thời gian"
                value={day.run.durationSec > 0 ? formatDuration(day.run.durationSec) : '—'}
              />
              <Stat label="đốt" value={n(day.run.burnKcal ?? 0)} />
            </div>
          ) : (
            <p className="empty" style={{ padding: '10px 0 2px' }}>
              {runDay
                ? 'Chưa nhập số liệu buổi chạy.'
                : 'Ngày này không chọn buổi chạy.'}
            </p>
          )}
          {runDay && (
            <button
              className={`badge turbo${day.turbo ? '' : ' off'}`}
              style={{ marginTop: 12 }}
              aria-pressed={Boolean(day.turbo)}
              onClick={() => setTurbo(date, !day.turbo)}
            >
              <IconTurbo className="ico" />
              {day.turbo ? 'Turbo · có calisthenic' : '+ Turbo'}
            </button>
          )}
        </SessionCard>
      ),
    },
    {
      key: 'lift',
      active: liftDay,
      node: (
        <SessionCard active={liftDay}>
          <div className="between" style={{ marginBottom: 10 }}>
            <h2 className="h2">
              Buổi tạ{gymLabel ? ` · ${gymLabel}` : ''}
            </h2>
            <span className="dim">{liftDay ? 'sửa ở tab Bài tập' : 'không chọn'}</span>
          </div>
          <LiftSummary
            id="today-gym"
            entries={gymLifts}
            exById={exById}
            bodyKg={data.settings.weightKg}
            empty={
              liftDay ? 'Chưa log bài nào — nhập ở tab Bài tập.' : 'Ngày này không chọn buổi tạ.'
            }
          />
          {day.walk && (
            <div className="between walk-line">
              <span className="row" style={{ gap: 6, minWidth: 0 }}>
                <IconWalk className="ico walk-ico" />
                <span style={{ whiteSpace: 'nowrap' }}>Đi bộ dốc</span>
                <span className="dim num truncate">{walkLabel(day.walk)}</span>
              </span>
              <span className="num" style={{ color: 'var(--lime)', whiteSpace: 'nowrap' }}>
                +{n(day.walk.burnKcal)} kcal
              </span>
            </div>
          )}
        </SessionCard>
      ),
    },
    {
      key: 'calisthenic',
      active: turbo,
      node: (
        <SessionCard active={turbo} turbo={turbo}>
          <div className="between" style={{ marginBottom: 10 }}>
            <h2 className="h2">Buổi calisthenic</h2>
            <span className="dim">{turbo ? 'sửa ở tab Bài tập' : 'không chọn'}</span>
          </div>
          <LiftSummary
            id="today-calisthenic"
            entries={calLifts}
            exById={exById}
            bodyKg={data.settings.weightKg}
            empty={
              turbo
                ? 'Chưa log bài nào — nhập ở tab Bài tập.'
                : 'Ngày này không chọn buổi calisthenic.'
            }
          />
        </SessionCard>
      ),
    },
  ]
  const orderedSessions = [...sessions].sort((a, b) => Number(b.active) - Number(a.active))

  return (
    <div className="screen">
      <header className="col today-head" style={{ gap: 12 }}>
        <div className="between">
          <h1 className="display">
            {dayLabel(date)}
            <br />
            <span className="soft">
              {weekday(date)} {shortDate(date)}
            </span>
          </h1>
          <div className="row" style={{ gap: 6 }}>
            <button
              className="btn sm"
              onClick={() => setDate(shiftDate(date, -1))}
              aria-label="Ngày trước"
            >
              ‹
            </button>
            <button
              className="btn sm"
              onClick={() => setDate(shiftDate(date, 1))}
              disabled={date >= dateKey()}
              aria-label="Ngày sau"
            >
              ›
            </button>
          </div>
        </div>

        <DayTypeBar date={date} />
      </header>

      {orderedSessions.map((s) => (
        <Fragment key={s.key}>{s.node}</Fragment>
      ))}

      {running && <RunSheet date={date} onClose={() => setRunning(false)} />}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="num" style={{ fontSize: 18, fontWeight: 700 }}>
        {value}
      </div>
      <div className="dim">{label}</div>
    </div>
  )
}

/** Bản inline của `Stat` — dùng trong nút mở/thu gọn buổi tập. */
function InlineStat({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-stat">
      <span className="num" style={{ fontSize: 18, fontWeight: 700 }}>
        {value}
      </span>
      <span className="dim">{label}</span>
    </span>
  )
}

/**
 * Thẻ một loại buổi tập. Ngày này không chọn loại đó thì thẻ vẫn hiện nguyên
 * chỗ nhưng mờ và khoá lại — ngày nghỉ là ba thẻ mờ hết, ngày turbo là thẻ tạ
 * mờ. Ruột thẻ vẫn vẽ như thường: buổi đã log mà nhãn ngày lỡ tắt thì vẫn đọc
 * được số, chỉ là không sửa được.
 */
function SessionCard({
  active,
  turbo,
  children,
}: {
  active: boolean
  turbo?: boolean
  children: React.ReactNode
}) {
  return (
    <section
      className={active ? `card${turbo ? ' card-turbo' : ''}` : 'card card-off'}
      aria-disabled={active ? undefined : 'true'}
    >
      {children}
    </section>
  )
}

/**
 * Tổng kết + danh sách bài của một buổi tập, dùng chung cho thẻ tạ và calisthenic.
 * Mặc định chỉ hiện bốn con số tổng — bấm vào mới mở danh sách từng bài.
 */
function LiftSummary({
  entries,
  exById,
  bodyKg,
  empty,
  id,
}: {
  entries: LiftEntry[]
  exById: Map<string, Exercise>
  bodyKg: number
  empty: string
  id: string
}) {
  const [open, setOpen] = useState(false)

  if (entries.length === 0) {
    return (
      <p className="empty" style={{ padding: '10px 0 2px' }}>
        {empty}
      </p>
    )
  }

  const workout = summarize(entries, exById, bodyKg)
  return (
    <>
      <button
        className="lift-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {/* span chứ không phải div: nội dung nút chỉ được chứa phần tử inline */}
        <span className="grid4 grow" style={{ textAlign: 'center' }}>
          <InlineStat label="bài" value={n(workout.exercises)} />
          <InlineStat label="set" value={n(workout.sets)} />
          <InlineStat label="rep" value={n(workout.reps)} />
          <InlineStat label="volume" value={volumeShort(workout.volume)} />
        </span>
        {/* xoay cái span bọc ngoài chứ không xoay thẳng thẻ <svg>: transform trên
            phần tử SVG gốc không phải trình duyệt nào cũng áp */}
        <span className="lift-caret">
          <IconChevron />
        </span>
      </button>

      <div className="list" id={id} hidden={!open} style={{ marginTop: 6 }}>
        {entries.map((entry) => {
          const ex = exById.get(entry.exerciseId)
          if (!ex) return null
          return (
            <div key={entry.id} className="list-item">
              <span className="grow truncate">{ex.name}</span>
              <span className="dim num">
                {entry.sets.map((s) => shortSet(s)).join(' · ')}
              </span>
              <span className="entry-kcal">
                {volumeShort(entryVolume(ex, entry, bodyKg))}
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}
