import { useLayoutEffect, useMemo, useState } from 'react'
import { IconArrowDown, IconCheck, IconChevron, IconEqual, IconTurbo } from '../components/icons'
import { LiftSession } from '../components/LiftSession'
import { RunSheet } from '../components/RunSheet'
import { ScoreFoot, Scoreboard, type Tone } from '../components/Scoreboard'
import { SessionReview } from '../components/SessionReview'
import { SwitchSheet } from '../components/SwitchSheet'
import { dateKey } from '../lib/dates'
import { n, shortDate, weekday } from '../lib/format'
import { useData, useDrafts } from '../lib/hooks'
import { isBodyweight, planWithTargets, summarize } from '../lib/lift'
import { LIFT_GROUPS, LIFT_GROUP_LABELS } from '../lib/muscles'
import { formatDuration, formatPace, paceSecPerKm } from '../lib/run'
import { chooseWorkout, exerciseMap, getDay, setLiftDone, setTurbo } from '../lib/storage'
import {
  dayPlan,
  daysSinceGroup,
  planAsEntries,
  recentRuns,
  sessionToBeat,
  suggestWorkout,
  weekLeft,
  weekOf,
  weekTotals,
  workoutName,
  workoutOptions,
  workoutRows,
  type Act,
  type ActState,
  type Beat,
  type PastRun,
  type Row,
} from '../lib/today'
import type { AppData, Exercise, LiftMode, LiftSet } from '../lib/types'
import { walkLabel } from '../lib/walk'

/** Màn hình con đang mở chồng lên bảng. */
type Open =
  | { kind: 'switch'; more?: boolean }
  | { kind: 'run' }
  | { kind: 'session'; mode: LiftMode }
  | { kind: 'review'; mode: LiftMode }

interface BoardProps {
  data: AppData
  date: string
  past: boolean
  exById: Map<string, Exercise>
  /** phần chung của bảng: ngày, tuần, nút cài đặt */
  head: Omit<Parameters<typeof Scoreboard>[0], 'tone' | 'title' | 'value' | 'unit' | 'note'>
  open: (o: Open) => void
  /** các phần khác của cùng ngày */
  others: React.ReactNode
}

/**
 * Màn Hôm nay: một bảng điểm cho việc cần làm tiếp theo. Con số to là buổi trước —
 * thứ hôm nay phải vượt — và đổi thành kết quả khi tập xong.
 */
export function Today({
  date,
  setDate,
  onSettings,
}: {
  date: string
  setDate: (d: string) => void
  onSettings: () => void
}) {
  const data = useData()
  const today = dateKey()
  const exById = useMemo(() => exerciseMap(data), [data])
  const [opened, setOpened] = useState<Open | null>(null)
  const plan = dayPlan(data, date, exById, today)
  const turbo = Boolean(getDay(date, data).turbo)

  const act = typeof plan.main === 'string' ? plan.main : plan.main.act
  const state = typeof plan.main === 'string' ? 'todo' : plan.main.state
  const tone: Tone =
    act === 'run' ? (turbo ? 'calisthenic' : 'run') : act === 'open' ? 'gym' : act

  // Tab đang chọn mang cùng màu với ngày.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.tone = tone
    return () => {
      delete root.dataset.tone
    }
  }, [tone])

  const board: BoardProps = {
    data,
    date,
    past: date < today,
    exById,
    head: { date, setDate, onSettings, week: weekOf(data, date) },
    open: setOpened,
    others: (
      <OtherActs acts={plan.others} data={data} date={date} exById={exById} open={setOpened} />
    ),
  }
  const close = () => setOpened(null)

  return (
    <div className="today" key={date}>
      {act === 'rest' ? (
        <RestBoard {...board} />
      ) : act === 'run' ? (
        <RunBoard {...board} tone={tone} done={state === 'done'} turbo={turbo} />
      ) : (
        <LiftBoard {...board} mode={act === 'open' ? 'gym' : act} state={state} />
      )}

      {opened?.kind === 'switch' && (
        <SwitchSheet
          date={date}
          title={
            opened.more ? 'Tập thêm gì?' : date < today ? 'Hôm đó tập gì?' : 'Hôm nay tập gì?'
          }
          currentKey={
            act === 'open' ? suggestWorkout(workoutOptions(data, date, exById), 'gym')?.key : undefined
          }
          onClose={close}
          onFree={(mode) => setOpened({ kind: 'session', mode })}
        />
      )}
      {opened?.kind === 'run' && <RunSheet date={date} onClose={close} />}
      {opened?.kind === 'session' && (
        <LiftSession date={date} mode={opened.mode} onClose={close} />
      )}
      {opened?.kind === 'review' && (
        <SessionReview
          date={date}
          mode={opened.mode}
          onClose={close}
          onEdit={() => {
            setLiftDone(date, opened.mode, false)
            setOpened({ kind: 'session', mode: opened.mode })
          }}
        />
      )}
    </div>
  )
}

// ---------------- buổi tạ / calisthenic ----------------

const kg = (v: number) => n(Math.round(v))

/** "45 × 11" · tay không: "11 rep" · đeo tạ: "+8 × 11" */
function shortLoad(ex: Exercise, s: LiftSet): string {
  if (!isBodyweight(ex)) return `${n(s.kg, 2)} × ${s.reps}`
  return s.kg > 0 ? `+${n(s.kg, 2)} × ${s.reps}` : `${s.reps} rep`
}

/** "4 set, mỗi tay" — cách đọc số kg của bài, không có nó thì 12 × 10 dễ hiểu lầm. */
function setsNote(row: Row): string {
  const side = row.ex.perSide
    ? row.ex.gear === 'db'
      ? ', mỗi tay'
      : ', mỗi bên'
    : row.ex.unilateral
      ? ', từng bên'
      : ''
  return `${row.sets} set${side}`
}

function beatNote(beat: Beat | undefined, mode: LiftMode, past: boolean, state: ActState): string {
  if (!beat) {
    return state === 'done'
      ? 'Buổi đầu tiên với nhóm cơ này, lấy làm mốc.'
      : 'Chưa có buổi cùng nhóm cơ để so. Hôm nay đặt mốc.'
  }
  const on = `buổi ${shortDate(beat.date)}`
  const part = beat.part ? ` phần ${beat.part}` : ''
  if (state === 'todo') {
    const total = mode === 'gym' ? 'Tổng tạ' : 'Tổng khối lượng'
    return `${total}${part} ${on}.${past ? '' : ' Hôm nay vượt qua nó.'}`
  }
  const diff = Math.round(Math.abs(beat.diff))
  if (diff === 0) return `Bằng đúng ${on}.`
  if (state === 'active') {
    return beat.diff < 0
      ? `Còn ${kg(diff)} kg${part} nữa là bằng ${on}.`
      : `Đã hơn ${on} được ${kg(diff)} kg${part}.`
  }
  const pct = Math.round(Math.abs(beat.pct))
  return `${beat.diff > 0 ? 'Hơn' : 'Kém'} ${kg(diff)} kg${part} so với ${on}${
    pct > 0 ? `, tức ${pct}%` : ''
  }.`
}

function LiftBoard({
  data,
  date,
  past,
  exById,
  head,
  open,
  others,
  mode,
  state,
}: BoardProps & { mode: LiftMode; state: ActState }) {
  const drafts = useDrafts()
  const day = getDay(date, data)
  const inMode = (e: { exerciseId: string }) => exById.get(e.exerciseId)?.mode === mode
  const lifts = (day.lifts ?? []).filter(inMode)
  const chosen = state === 'done' ? [] : (day.plan ?? []).filter(inMode)

  // Chưa chọn gì thì bảng hiện buổi đề xuất; chỉ ghi vào ngày khi bấm Bắt đầu.
  const suggestion = useMemo(
    () =>
      lifts.length === 0 && chosen.length === 0
        ? suggestWorkout(workoutOptions(data, date, exById), mode)
        : undefined,
    [data, date, exById, mode, lifts.length, chosen.length],
  )
  const plan = useMemo(
    () => (suggestion ? planWithTargets(data, suggestion, date, exById) : chosen),
    [data, date, exById, suggestion, day.plan, mode, state],
  )

  const total = Math.round(summarize(lifts, exById, data.settings.weightKg).volume)
  const logged = new Set(lifts.map((e) => e.exerciseId))
  const whole = [...lifts, ...planAsEntries(plan.filter((p) => !logged.has(p.exerciseId)))]
  const beat = sessionToBeat(data, mode, date, whole, exById, lifts)
  const rows = workoutRows(data, date, plan, lifts, exById)
  const empty = rows.length === 0
  const name = suggestion?.name ?? workoutName(data, mode, whole, exById)
  const started =
    state === 'active' || Object.values(drafts).some((d) => d.date === date && inMode(d))
  const sets = rows.reduce((sum, r) => sum + r.sets, 0)

  const score =
    state !== 'todo'
      ? { value: kg(total), unit: 'kg' }
      : beat
        ? { value: kg(beat.volume), unit: 'kg' }
        : { value: n(sets), unit: 'set' }

  const start = () => {
    if (suggestion) chooseWorkout(date, mode, plan)
    open({ kind: 'session', mode })
  }

  if (empty) {
    return (
      <>
        <Scoreboard
          {...head}
          tone={mode}
          title={mode === 'gym' ? 'Hôm nay tập gì?' : 'Calisthenic'}
          value={`${head.week.filter((d) => d.done).length}/${data.settings.weeklyGoal}`}
          unit="buổi"
          note="Tập buổi đầu tiên để có mốc mà vượt."
        />
        <div className="today-body">
          <p className="today-hint">
            Tập xong một buổi, màn này sẽ hiện tổng tạ lần trước và mục tiêu cho từng bài. Lưu
            buổi đó thành buổi mẫu thì app tự nhắc buổi nào đã nghỉ đủ lâu.
          </p>
          {others}
        </div>
        <ScoreFoot>
          <button className="sb-btn main" data-tone={mode} onClick={start}>
            Bắt đầu tập
          </button>
          <button className="sb-btn" onClick={() => open({ kind: 'switch' })}>
            Đổi buổi
          </button>
        </ScoreFoot>
      </>
    )
  }

  const judged = rows.filter((r) => r.verdict && r.verdict !== 'new')
  const beaten = judged.filter((r) => r.verdict === 'up').length
  const caption =
    state === 'todo'
      ? `${rows.length} bài, kg × rep`
      : state === 'active'
        ? `Xong ${rows.filter((r) => r.logged).length} trong ${rows.length} bài`
        : judged.length > 0
          ? `Vượt ${beaten} trong ${judged.length} bài`
          : `${rows.length} bài, ${sets} set`

  return (
    <>
      <Scoreboard
        {...head}
        tone={mode}
        title={state === 'done' && !past ? `${name}, xong` : name}
        {...score}
        note={beatNote(beat, mode, past, state)}
      />
      <div className="today-body">
        <table className="sb-table" data-tone={mode}>
          <thead>
            <tr>
              <th scope="col">{caption}</th>
              <th scope="col">Lần trước</th>
              <th scope="col">{past ? weekday(date) : 'Hôm nay'}</th>
              {state !== 'todo' && (
                <th scope="col">
                  <span className="sr-only">So với lần trước</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ex.id}>
                <th scope="row">
                  <span className="sb-ex">{r.ex.name}</span>
                  <span className="sb-sub">{setsNote(r)}</span>
                </th>
                <td className="sb-last">{r.last ? shortLoad(r.ex, r.last) : 'mới'}</td>
                <td className="sb-now" data-dim={isDim(r, state) || undefined}>
                  {r.now ? shortLoad(r.ex, r.now) : 'đặt mốc'}
                </td>
                {state !== 'todo' && (
                  <td className="sb-mark" data-dim={isDim(r, state) || undefined}>
                    <Mark row={r} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {mode === 'gym' && day.walk && (
          <div className="sb-other">
            <span className="grow">
              <b>Đi bộ dốc</b>
              <span>{walkLabel(day.walk)}</span>
            </span>
            <span className="sb-other-num">{n(day.walk.burnKcal)} kcal</span>
          </div>
        )}
        {others}
      </div>

      <ScoreFoot>
        {state === 'done' ? (
          <>
            <button className="sb-btn main" onClick={() => open({ kind: 'review', mode })}>
              Xem chi tiết
            </button>
            {!past && (
              <button className="sb-btn" onClick={() => open({ kind: 'switch', more: true })}>
                Tập thêm
              </button>
            )}
          </>
        ) : (
          <>
            <button className="sb-btn main" data-tone={mode} onClick={start}>
              {started ? 'Tập tiếp' : 'Bắt đầu tập'}
            </button>
            {state === 'todo' && (
              <button className="sb-btn" onClick={() => open({ kind: 'switch' })}>
                Đổi buổi
              </button>
            )}
          </>
        )}
      </ScoreFoot>
    </>
  )
}

/** Số chưa có gì để khoe: bài chưa tập tới trong buổi đang dở, hoặc không vượt lần trước. */
const isDim = (r: Row, state: ActState) =>
  state !== 'todo' && (!r.logged || r.verdict === 'same' || r.verdict === 'down')

function Mark({ row }: { row: Row }) {
  if (!row.logged) return <span className="sr-only">chưa tập</span>
  const [Icon, label, cls] = {
    up: [IconArrowDown, 'Vượt lần trước', 'ico flip'],
    down: [IconArrowDown, 'Thấp hơn lần trước', 'ico'],
    same: [IconEqual, 'Bằng lần trước', 'ico'],
    new: [IconCheck, 'Lần đầu tập', 'ico'],
  }[row.verdict ?? 'new'] as [typeof IconCheck, string, string]
  return (
    <span role="img" aria-label={label}>
      <Icon className={cls} />
    </span>
  )
}

// ---------------- chạy ----------------

const RUN_ROWS = 4

function RunBoard({
  data,
  date,
  past,
  head,
  open,
  others,
  tone,
  done,
  turbo,
}: BoardProps & { tone: Tone; done: boolean; turbo: boolean }) {
  const runs = recentRuns(data, date, RUN_ROWS + 1)
  const mine = done ? runs[0] : undefined
  const prev = done ? runs[1] : runs[0]
  const hero = mine ?? prev
  const pace = hero ? paceSecPerKm(hero.run) : 0
  const score = !hero
    ? { value: '0', unit: 'km' }
    : pace > 0
      ? { value: formatPace(pace), unit: '/km' }
      : { value: n(hero.run.distanceKm, 1), unit: 'km' }

  return (
    <>
      <Scoreboard
        {...head}
        tone={tone}
        title={`${turbo ? 'Chạy bộ & calisthenic' : 'Chạy bộ'}${done && !past ? ', xong' : ''}`}
        {...score}
        note={mine ? runResult(mine, prev) : runTarget(prev, past)}
      />
      <div className="today-body">
        {runs.length > 0 ? (
          <table className="sb-table runs" data-tone={tone}>
            <thead>
              <tr>
                <th scope="col">
                  {Math.min(runs.length, RUN_ROWS)} lần gần nhất
                </th>
                <th scope="col">Quãng</th>
                <th scope="col">Giờ</th>
                <th scope="col">Pace</th>
              </tr>
            </thead>
            <tbody>
              {runs.slice(0, RUN_ROWS).map(({ date: d, run }, i) => (
                <tr key={d}>
                  <th scope="row">
                    <span className="sb-ex">
                      {weekday(d)} {shortDate(d)}
                    </span>
                  </th>
                  <td className="sb-last">{n(run.distanceKm, 1)} km</td>
                  <td className="sb-last">
                    {run.durationSec > 0 ? formatDuration(run.durationSec) : '–'}
                  </td>
                  <td className="sb-now" data-dim={i > 0 || undefined}>
                    {run.durationSec > 0 ? formatPace(paceSecPerKm(run)) : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="today-hint">
            Nhập quãng đường và thời gian, hoặc nạp file GPX / TCX từ đồng hồ. Lần sau pace
            hôm nay sẽ là con số phải vượt.
          </p>
        )}
        {others}
        <TurboRow date={date} on={turbo} />
      </div>

      <ScoreFoot>
        {done ? (
          <button className="sb-btn main" onClick={() => open({ kind: 'run' })}>
            Xem chi tiết
          </button>
        ) : (
          <button className="sb-btn main" data-tone={tone} onClick={() => open({ kind: 'run' })}>
            Nhập buổi chạy
          </button>
        )}
        {(!done || !past) && (
          <button className="sb-btn" onClick={() => open({ kind: 'switch', more: done })}>
            {done ? 'Tập thêm' : 'Đổi buổi'}
          </button>
        )}
      </ScoreFoot>
    </>
  )
}

function runTarget(prev: PastRun | undefined, past: boolean): string {
  if (!prev) return 'Chưa có buổi chạy nào. Buổi này đặt mốc.'
  const what = prev.run.durationSec > 0 ? 'Pace' : 'Quãng đường'
  const goal = prev.run.durationSec > 0 ? 'Nhanh hơn hoặc xa hơn.' : 'Hôm nay xa hơn.'
  return `${what} hôm ${shortDate(prev.date)}.${past ? '' : ` ${goal}`}`
}

function runResult({ run }: PastRun, prev: PastRun | undefined): string {
  const mine = `${n(run.distanceKm, 1)} km${
    run.durationSec > 0 ? ` trong ${formatDuration(run.durationSec)}` : ''
  }.`
  if (!prev) return `${mine} Buổi chạy đầu tiên.`
  const on = `hôm ${shortDate(prev.date)}`
  const further = run.distanceKm - prev.run.distanceKm
  const faster = Math.round(paceSecPerKm(prev.run) - paceSecPerKm(run))
  if (run.durationSec > 0 && prev.run.durationSec > 0 && faster > 0) {
    return `${mine} Nhanh hơn ${faster} giây mỗi km so với ${on}.`
  }
  // 0,05 km làm tròn ra 0,1 — dưới mức đó thì hai buổi dài như nhau
  if (further >= 0.05) return `${mine} Xa hơn ${n(further, 1)} km so với ${on}.`
  return mine
}

function TurboRow({ date, on }: { date: string; on: boolean }) {
  return (
    <button
      className="sb-turbo"
      role="switch"
      aria-checked={on}
      onClick={() => setTurbo(date, !on)}
    >
      <IconTurbo className="ico" />
      <span className="grow">
        <b>Turbo</b>
        <span>Chạy xong tập thêm calisthenic</span>
      </span>
      <i className="sb-switch" aria-hidden="true" />
    </button>
  )
}

// ---------------- nghỉ ----------------

/** Thanh dài nhất ứng với ít nhất từng này ngày — mới nghỉ 1 ngày không thành thanh đầy. */
const BAR_MIN_DAYS = 5
const BAR_MAX_DAYS = 14
const REST_ROWS = 6

function RestBoard({ data, date, past, exById, head, open }: BoardProps) {
  const done = head.week.filter((d) => d.done).length
  const totals = weekTotals(data, date, exById)
  const since = daysSinceGroup(data, date, exById)
  const groups = LIFT_GROUPS.flatMap((g) => {
    const days = since[g]
    return days === undefined ? [] : { g, days }
  })
    .sort((a, b) => b.days - a.days)
    .slice(0, REST_ROWS)
  const longest = groups[0]?.days ?? 0
  const scale = Math.min(BAR_MAX_DAYS, Math.max(BAR_MIN_DAYS, longest))

  return (
    <>
      <Scoreboard
        {...head}
        tone="rest"
        title={past ? 'Ngày nghỉ' : 'Hôm nay nghỉ'}
        value={`${done}/${data.settings.weeklyGoal}`}
        unit="buổi"
        note={past ? 'Số buổi đã tập trong tuần này.' : weekLeft(data, date)}
      />
      <div className="today-body">
        <div className="rest-totals">
          <p>
            <b>
              {kg(totals.kg)} <span>kg</span>
            </b>
            tạ đã nâng trong tuần
          </p>
          <p>
            <b>
              {n(totals.km, 1)} <span>km</span>
            </b>
            đã chạy
          </p>
        </div>
        {groups.length > 0 && (
          <>
            <h2 className="switch-label">Số ngày từ lần tập cuối</h2>
            <ul className="rest-groups">
              {groups.map(({ g, days }) => (
                <li key={g} data-hot={days === longest || undefined}>
                  <span>{LIFT_GROUP_LABELS[g]}</span>
                  <i style={{ width: `${Math.min(1, days / scale) * 100}%` }} />
                  <span>{days} ngày</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <ScoreFoot>
        <button className="sb-btn main" onClick={() => open({ kind: 'switch' })}>
          {past ? 'Ghi buổi tập' : 'Vẫn muốn tập'}
        </button>
      </ScoreFoot>
    </>
  )
}

// ---------------- phần khác của cùng ngày ----------------

/** Ngày có hơn một buổi: bảng hiện buổi cần làm tiếp, các buổi kia thành dòng nhỏ. */
function OtherActs({
  acts,
  data,
  date,
  exById,
  open,
}: {
  acts: { act: Act; state: ActState }[]
  data: AppData
  date: string
  exById: Map<string, Exercise>
  open: (o: Open) => void
}) {
  const day = getDay(date, data)
  return acts.map(({ act, state }) => {
    if (act === 'run') {
      const run = state === 'done' ? day.run : undefined
      return (
        <button key={act} className="sb-other" onClick={() => open({ kind: 'run' })}>
          <span className="grow">
            <b>Chạy bộ</b>
            <span>{run ? `${n(run.distanceKm, 1)} km` : 'Chưa nhập'}</span>
          </span>
          {run && run.durationSec > 0 && (
            <span className="sb-other-num">{formatPace(paceSecPerKm(run))} /km</span>
          )}
          <IconChevron className="ico right" />
        </button>
      )
    }
    const lifts = (day.lifts ?? []).filter((e) => exById.get(e.exerciseId)?.mode === act)
    const s = summarize(lifts, exById, data.settings.weightKg)
    return (
      <button
        key={act}
        className="sb-other"
        onClick={() => open({ kind: state === 'done' ? 'review' : 'session', mode: act })}
      >
        <span className="grow">
          <b>{act === 'gym' ? 'Buổi gym' : 'Calisthenic'}</b>
          <span>
            {lifts.length > 0
              ? `${s.exercises} bài, ${s.sets} set${state === 'done' ? '' : ', đang dở'}`
              : 'Chưa tập'}
          </span>
        </span>
        {s.volume > 0 && <span className="sb-other-num">{kg(s.volume)} kg</span>}
        <IconChevron className="ico right" />
      </button>
    )
  })
}
