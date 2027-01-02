import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clearDraft, clearDrafts, getDraft, saveDraft, type DraftRow } from '../lib/draft'
import { dayLabel, matchName, n, shortDate, weekday } from '../lib/format'
import { useData, useDrafts } from '../lib/hooks'
import {
  GEAR_LABELS,
  e1rm,
  asLogged,
  isBodyweight,
  kgStepFor,
  lastSetsFor,
  parseKg,
  planFromSession,
  planWithTargets,
  priorBestE1rm,
  recentSessions,
  setReps,
  setVolume,
  shortSet,
  suggestDropKg,
  summarize,
  swapOptions,
  targetSets,
  usableItems,
} from '../lib/lift'
import { dateKey } from '../lib/dates'
import { LIFT_GROUP_LABELS, SUB_LABELS, sessionLabel } from '../lib/muscles'
import { lastExerciseNote, lastWorkoutNote } from '../lib/notes'
import { clearRest, primeAudio, restSecFor, startRest, useRest } from '../lib/rest'
import {
  doneSets,
  editRowField,
  focusIndex,
  initialRows,
  isValidSet,
  kgInput,
  moveRow,
  openDrafts,
  pendingIndexes,
  rowToSet,
  tickRows,
} from '../lib/setRows'
import {
  activeExercises,
  addToPlan,
  clearPlan,
  clearWorkout,
  exerciseMap,
  getDay,
  saveWorkoutTemplate,
  setExerciseNote,
  setLiftEntry,
  setWalk,
  setWorkoutNote,
  swapExercise,
} from '../lib/storage'
import { beatNote, planAsEntries, sessionToBeat, shortLoad, workoutName } from '../lib/today'
import type { AppData, Exercise, LiftEntry, LiftMode, LiftSet, PlanItem } from '../lib/types'
import { useWakeLock } from '../lib/wakeLock'
import { walkLabel } from '../lib/walk'
import { ConfirmPopup } from './ConfirmPopup'
import { ExerciseForm } from './ExerciseForm'
import { FinishSession } from './FinishSession'
import { GroupFilter, NO_FILTER, matchesFilter } from './GroupFilter'
import { IconArrowDown, IconCheck, IconTrash, IconX } from './icons'
import { LastNote, NoteField } from './Note'
import { Page } from './Page'
import { PlaylistButton } from './PlaylistButton'
import { RestBar } from './RestBar'
import { ScoreNumber } from './Scoreboard'
import { Stepper } from './Stepper'
import { useSetDrag } from './useSetDrag'
import { useSetSwipe } from './useSetSwipe'
import { WalkForm } from './WalkForm'

type View =
  | { kind: 'session' }
  | { kind: 'pick' }
  | { kind: 'edit'; exerciseId: string }
  | { kind: 'swap'; exerciseId: string }
  | { kind: 'form'; exerciseId?: string }
  | { kind: 'save-template' }
  | { kind: 'walk' }

/**
 * Luồng buổi tập, mỗi bước một trang toàn màn hình: buổi tập → chọn bài → nhập
 * set → sửa bài. Nút ‹ lùi đúng một bước, về tới trang buổi tập thì đóng hẳn.
 */
export function LiftSession({
  date,
  mode,
  onClose,
  initialExerciseId,
}: {
  date: string
  mode: LiftMode
  onClose: () => void
  /** mở thẳng bảng nhập set của bài này — dùng khi tiếp tục bản nháp */
  initialExerciseId?: string
}) {
  const data = useData()
  const drafts = useDrafts()
  const day = getDay(date, data)
  const bodyKg = data.settings.weightKg
  const exercises = useMemo(
    () => activeExercises(data).filter((ex) => ex.mode === mode),
    [data, mode],
  )
  const exById = useMemo(() => exerciseMap(data), [data])
  const [view, setView] = useState<View>(
    initialExerciseId ? { kind: 'edit', exerciseId: initialExerciseId } : { kind: 'session' },
  )
  const [finishing, setFinishing] = useState(false)
  const [clearing, setClearing] = useState(false)
  const rest = useRest()
  // Ghi bù buổi cũ thì không cần giữ màn sáng.
  useWakeLock(date === dateKey())
  // Đồng hồ nghỉ dính đáy mọi trang của buổi tập — đổi sang bài khác vẫn thấy.
  const restBar = rest ? <RestBar /> : null

  // Trang gym chỉ hiện bài gym, trang calisthenic chỉ hiện bài thể trọng.
  const inMode = (exerciseId: string) => exById.get(exerciseId)?.mode === mode
  const lifts = (day.lifts ?? []).filter((e) => inMode(e.exerciseId))
  const plan = (day.plan ?? []).filter((p) => inMode(p.exerciseId))
  const toSession = () => setView({ kind: 'session' })

  if (view.kind === 'pick') {
    return (
      <Page title="Chọn bài" onBack={toSession} tone={mode}>
        <PickView
          exercises={exercises}
          date={date}
          loggedIds={new Set(lifts.map((e) => e.exerciseId))}
          plannedIds={new Set(plan.map((p) => p.exerciseId))}
          onPick={(id) => setView({ kind: 'edit', exerciseId: id })}
          onCreate={() => setView({ kind: 'form' })}
        />
      </Page>
    )
  }

  if (view.kind === 'form') {
    const back = () =>
      setView(view.exerciseId ? { kind: 'edit', exerciseId: view.exerciseId } : { kind: 'pick' })
    return (
      <Page
        title={view.exerciseId ? 'Sửa bài tập' : 'Bài tập mới'}
        onBack={back}
        tone={mode}
      >
        <ExerciseForm
          existing={view.exerciseId ? exById.get(view.exerciseId) : undefined}
          defaultGroup={mode === 'calisthenic' ? 'back' : 'chest'}
          mode={mode}
          onDone={(id) => setView({ kind: 'edit', exerciseId: id })}
          onCancel={back}
          onDeleted={toSession}
        />
      </Page>
    )
  }

  if (view.kind === 'edit') {
    const ex = exById.get(view.exerciseId)
    if (!ex) {
      toSession()
      return null
    }
    const entry = lifts.find((e) => e.exerciseId === ex.id)
    const planned = plan.find((p) => p.exerciseId === ex.id)?.sets
    // Tập đủ set rồi thì không còn gì để đổi.
    const canSwap = planned
      ? (entry?.sets.length ?? 0) < planned.length
      : !entry || Boolean(getDraft(date, ex.id))
    return (
      <Page
        title={ex.name}
        onBack={toSession}
        footer={restBar}
        tone={mode}
        action={
          <>
            {canSwap && (
              <button
                className="sb-btn small"
                onClick={() => setView({ kind: 'swap', exerciseId: ex.id })}
              >
                Đổi bài
              </button>
            )}
            <PlaylistButton playlist={data.settings.playlist} />
          </>
        }
      >
        <SetEditor
          key={ex.id}
          ex={asLogged(ex, entry)}
          date={date}
          planned={planned}
          onDone={toSession}
          onEditExercise={() => setView({ kind: 'form', exerciseId: ex.id })}
        />
      </Page>
    )
  }

  if (view.kind === 'swap') {
    const ex = exById.get(view.exerciseId)
    if (!ex) {
      toSession()
      return null
    }
    const done = lifts.find((e) => e.exerciseId === ex.id)?.sets.length ?? 0
    const count =
      plan.find((p) => p.exerciseId === ex.id)?.sets.length ?? getDraft(date, ex.id)?.rows.length ?? 3
    const left = Math.max(1, count - done)
    return (
      <Page
        title="Đổi bài"
        onBack={() => setView({ kind: 'edit', exerciseId: ex.id })}
        footer={restBar}
        tone={mode}
      >
        <SwapView
          data={data}
          date={date}
          ex={ex}
          done={done}
          left={left}
          options={swapOptions(
            data,
            ex,
            exercises,
            new Set([...lifts, ...plan].map((e) => e.exerciseId)),
            date,
          )}
          onPick={(id) => {
            const [item] = planWithTargets(data, { items: [{ exerciseId: id, sets: left }] }, date, exById)
            swapExercise(date, ex.id, item)
            clearDraft(date, ex.id)
            setView({ kind: 'edit', exerciseId: id })
          }}
        />
      </Page>
    )
  }

  if (view.kind === 'walk') {
    return <WalkForm date={date} onDone={toSession} />
  }

  if (view.kind === 'save-template') {
    return (
      <Page title="Lưu thành buổi mẫu" onBack={toSession} tone={mode}>
        <SaveTemplateView
          data={data}
          mode={mode}
          lifts={lifts}
          exById={exById}
          onDone={toSession}
        />
      </Page>
    )
  }

  const total = Math.round(summarize(lifts, exById, bodyKg).volume)
  const open = openDrafts(drafts, date, mode, exById)
  const rows = sessionRows(
    lifts,
    plan,
    open.map((d) => d.ex),
    exById,
  )
  const unlogged = plan.filter((p) => !lifts.some((e) => e.exerciseId === p.exerciseId))
  const fresh = lifts.length === 0 && plan.length === 0
  const title = mode === 'gym' ? 'Buổi tập tạ' : 'Buổi calisthenic'
  const hasDraft = (id: string) => open.some((d) => d.ex.id === id)
  // Set đã điền mà chưa tick, nằm trong nháp — vẫn đủ để bấm hoàn thành.
  const canFinish = lifts.length > 0 || open.some((d) => d.pending.length > 0)
  const walk = mode === 'gym' ? day.walk : undefined
  const offerWalk = mode === 'gym' && canFinish && !walk
  // Việc kế tiếp là nút màu: bài đang dở hoặc bài chưa tập, hết bài thì đi bộ dốc,
  // xong cả thì hoàn thành. Hoàn thành lúc nào cũng có, lùi xuống nút xám khi còn việc.
  // Bài ngoài kế hoạch mới mở ra xem, chưa tick set nào, thì không giành nút này.
  const mine = rows.filter((r) => r.entry || r.planned)
  const next =
    mine.find((r) => hasDraft(r.ex.id)) ??
    mine.find((r) => !r.entry) ??
    (fresh ? rows[0] : undefined)

  // Cùng con số và cùng câu với bảng Hôm nay: buổi phải vượt, rồi tổng tạ đang lên.
  const whole = [...lifts, ...planAsEntries(unlogged)]
  const beat = sessionToBeat(data, mode, date, whole, exById, lifts)
  const score =
    lifts.length > 0
      ? { value: n(total), unit: 'kg' }
      : beat
        ? { value: n(Math.round(beat.volume)), unit: 'kg' }
        : { value: n(plan.reduce((sum, p) => sum + p.sets.length, 0)), unit: 'set' }

  // Popup hoàn thành đang mở thì cả hàng nút tắt: nền đã mờ mà nút vẫn sáng trông như
  // còn bấm được.
  const finishBtn = (main: boolean) => (
    <button
      className={`sb-btn${main ? ' main' : ''}`}
      data-tone={main ? mode : undefined}
      aria-label="Hoàn thành buổi tập"
      disabled={finishing}
      onClick={() => setFinishing(true)}
    >
      {main ? 'Hoàn thành buổi tập' : 'Hoàn thành'}
    </button>
  )

  return (
    <Page
      title={date === dateKey() ? title : `${title}, ${dayLabel(date)}`}
      onBack={onClose}
      tone={mode}
      action={<PlaylistButton playlist={data.settings.playlist} />}
      board={
        fresh ? undefined : (
          <section className="sb" data-tone={mode}>
            <h1 className="sb-title">{workoutName(data, mode, whole, exById)}</h1>
            <ScoreNumber {...score} />
            <p className="sb-note">
              {beatNote(beat, mode, date < dateKey(), lifts.length > 0 ? 'active' : 'todo')}
            </p>
          </section>
        )
      }
      footer={
        <>
          {restBar}
          <div className="ws-foot">
            {next ? (
              <button
                className="sb-btn main ws-next"
                data-tone={mode}
                disabled={finishing}
                onClick={() => setView({ kind: 'edit', exerciseId: next.ex.id })}
              >
                <span>{hasDraft(next.ex.id) ? 'Tập tiếp' : 'Bài tiếp theo'}</span>
                <b>{next.ex.name}</b>
              </button>
            ) : offerWalk ? (
              <button
                className="sb-btn main"
                data-tone={mode}
                disabled={finishing}
                onClick={() => setView({ kind: 'walk' })}
              >
                Đi bộ dốc
              </button>
            ) : (
              !canFinish && (
                <button
                  className="sb-btn main"
                  data-tone={mode}
                  onClick={() => setView({ kind: 'pick' })}
                >
                  + Thêm bài
                </button>
              )
            )}
            {canFinish && finishBtn(!next && !offerWalk)}
          </div>
        </>
      }
    >
      {!fresh && <LastNote note={lastWorkoutNote(data, mode, date)} />}

      {fresh && <StartSession data={data} date={date} mode={mode} exById={exById} />}

      {(rows.length > 0 || walk) && (
        <div className="ws-rows">
          {rows.map(({ ex, entry, planned }) => {
            const done = entry?.sets.length ?? 0
            return (
              <button
                key={ex.id}
                className="list-item ws-row"
                data-done={(entry && !hasDraft(ex.id)) || undefined}
                onClick={() => setView({ kind: 'edit', exerciseId: ex.id })}
              >
                <span className="grow">
                  <span className="sb-ex">{ex.name}</span>
                  <span className="ws-sets num">
                    {entry
                      ? entry.sets.map((s) => shortSet(s)).join('  ·  ')
                      : planLabel(planned ?? [])}
                  </span>
                  {hasDraft(ex.id) && (
                    <span className="sb-sub ws-open">
                      {entry ? 'Còn set chưa tick' : 'Đã mở, chưa tick set nào'}
                    </span>
                  )}
                </span>
                <span className="ws-count">
                  {planned ? `${done}/${planned.length}` : done}
                  <small>set</small>
                </span>
              </button>
            )
          })}
          {walk && (
            <button
              className="list-item ws-row"
              data-done
              onClick={() => setView({ kind: 'walk' })}
            >
              <span className="grow">
                <span className="sb-ex">Đi bộ dốc</span>
                <span className="ws-sets num">{walkLabel(walk)}</span>
              </span>
              <span className="ws-count">
                {n(walk.burnKcal)}
                <small>kcal</small>
              </span>
            </button>
          )}
        </div>
      )}

      {(!fresh || canFinish) && (
        <div className="ws-add">
          <button className="sb-btn" onClick={() => setView({ kind: 'pick' })}>
            + Thêm bài
          </button>
          {offerWalk && (next || fresh) && (
            <button className="sb-btn" onClick={() => setView({ kind: 'walk' })}>
              + Đi bộ dốc
            </button>
          )}
        </div>
      )}

      {!fresh && (
        <NoteField
          label="Ghi chú buổi tập"
          placeholder="VD: đau vai phải, ngủ ít"
          value={day.liftNotes?.[mode] ?? ''}
          onSave={(text) => setWorkoutNote(date, mode, text)}
        />
      )}

      {!fresh && (
        <div className="ws-links">
          {lifts.length > 0 && (
            <button onClick={() => setView({ kind: 'save-template' })}>Lưu thành buổi mẫu</button>
          )}
          {unlogged.length > 0 && (
            <button
              onClick={() =>
                clearPlan(
                  date,
                  unlogged.map((p) => p.exerciseId),
                )
              }
            >
              Bỏ {unlogged.length} bài chưa tập khỏi kế hoạch
            </button>
          )}
          <button className="danger" onClick={() => setClearing(true)}>
            Xoá cả buổi tập
          </button>
        </div>
      )}

      {clearing && (
        <ConfirmPopup
          tone={mode}
          title="Xoá cả buổi tập này?"
          text={
            lifts.length > 0
              ? `${lifts.reduce((sum, e) => sum + e.sets.length, 0)} set đã tick của ${lifts.length} bài${walk ? ', cả phần đi bộ dốc,' : ''} sẽ mất, không lấy lại được.`
              : walk
                ? 'Kế hoạch và phần đi bộ dốc của buổi này sẽ mất, không lấy lại được.'
                : 'Chưa có set nào được tick. Kế hoạch của buổi này sẽ bị bỏ.'
          }
          yes="Xoá buổi tập"
          onNo={() => setClearing(false)}
          onYes={() => {
            const ids = rows.map((r) => r.ex.id)
            clearWorkout(date, ids, mode)
            clearDrafts(date, ids)
            if (walk) setWalk(date, undefined)
            clearRest()
            onClose()
          }}
        />
      )}

      {finishing && (
        <FinishSession
          date={date}
          mode={mode}
          onCancel={() => setFinishing(false)}
          onDone={onClose}
        />
      )}
    </Page>
  )
}

interface SessionRow {
  ex: Exercise
  entry?: LiftEntry
  planned?: LiftSet[]
}

/**
 * Thứ tự trong buổi: đi theo kế hoạch trước (đúng thứ tự định tập), bài log
 * ngoài kế hoạch nối vào sau theo giờ log, cuối cùng là bài mới mở ra mà chưa tick set
 * nào — không hiện ở đây thì lúc hoàn thành bị hỏi về một bài không thấy đâu.
 */
function sessionRows(
  lifts: LiftEntry[],
  plan: PlanItem[],
  opened: Exercise[],
  exById: Map<string, Exercise>,
): SessionRow[] {
  const out: SessionRow[] = []
  for (const p of plan) {
    const ex = exById.get(p.exerciseId)
    if (!ex) continue
    out.push({ ex, entry: lifts.find((e) => e.exerciseId === p.exerciseId), planned: p.sets })
  }
  for (const entry of lifts) {
    if (plan.some((p) => p.exerciseId === entry.exerciseId)) continue
    const ex = exById.get(entry.exerciseId)
    if (ex) out.push({ ex, entry })
  }
  for (const ex of opened) {
    if (!out.some((r) => r.ex.id === ex.id)) out.push({ ex })
  }
  return out
}

const planLabel = (sets: LiftSet[]) =>
  sets.map((s) => (s.reps > 0 ? shortSet(s) : '?')).join('  ·  ')

// ---------------- bắt đầu buổi: lặp lại buổi gần đây + buổi mẫu ----------------

function StartSession({
  data,
  date,
  mode,
  exById,
}: {
  data: AppData
  date: string
  mode: LiftMode
  exById: Map<string, Exercise>
}) {
  const recent = recentSessions(data, mode, date, exById)
  const templates = (data.workoutTemplates ?? [])
    .filter((t) => t.mode === mode)
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))

  return (
    <>
      {recent.length > 0 ? (
        <section className="ws-start">
          <h2>Lặp lại buổi gần đây</h2>
          <p>Log sẵn bài và set của một buổi cũ, hôm nay chỉ việc tick từng set.</p>
          <div className="list">
            {recent.map((s) => {
              const entries = s.entries.filter((e) => !exById.get(e.exerciseId)?.deleted)
              const sets = entries.reduce((sum, e) => sum + e.sets.length, 0)
              return (
                <div key={s.date} className="list-item compact">
                  <span className="grow">
                    <span className="sb-ex">
                      {sessionLabel(s.entries, exById) || 'Buổi tập'}
                    </span>
                    <span className="sb-sub">
                      {weekday(s.date)} {shortDate(s.date)}, {entries.length} bài, {sets} set
                    </span>
                  </span>
                  <button
                    className="sb-btn small"
                    disabled={entries.length === 0}
                    onClick={() => addToPlan(date, planFromSession({ ...s, entries }))}
                  >
                    Log sẵn
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      ) : (
        <p className="ws-hint">
          Chưa có buổi nào trước {dayLabel(date).toLowerCase()} để lặp lại. Bấm Thêm bài để
          bắt đầu.
        </p>
      )}

      {templates.length > 0 && (
        <section className="ws-start">
          <h2>Buổi mẫu</h2>
          <div className="list">
            {templates.map((t) => {
              const items = usableItems(t.items, exById)
              const sets = items.reduce((sum, i) => sum + i.sets, 0)
              const label = sessionLabel(
                items.map((i) => ({ exerciseId: i.exerciseId, sets: Array(i.sets) })),
                exById,
              )
              return (
                <div key={t.id} className="list-item compact">
                  <span className="grow">
                    <span className="sb-ex">{t.name}</span>
                    <span className="sb-sub">
                      {label && label !== t.name ? `${label}, ` : ''}
                      {items.length} bài, {sets} set
                    </span>
                  </span>
                  <button
                    className="sb-btn small"
                    disabled={items.length === 0}
                    onClick={() => addToPlan(date, planWithTargets(data, t, date, exById))}
                  >
                    Dùng
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
}

// ---------------- lưu buổi mẫu ----------------

function SaveTemplateView({
  data,
  mode,
  lifts,
  exById,
  onDone,
}: {
  data: AppData
  mode: LiftMode
  lifts: LiftEntry[]
  exById: Map<string, Exercise>
  onDone: () => void
}) {
  const existing = (data.workoutTemplates ?? []).filter((t) => t.mode === mode)
  const [name, setName] = useState(() => {
    const base =
      sessionLabel(lifts, exById) || (mode === 'gym' ? 'Buổi tập' : 'Calisthenic')
    const taken = new Set(existing.map((t) => t.name.trim().toLowerCase()))
    const letter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      .split('')
      .find((l) => !taken.has(`${base} ${l}`.toLowerCase()))
    return `${base} ${letter ?? ''}`.trim()
  })
  const items = lifts
    .filter((e) => exById.has(e.exerciseId))
    .map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length }))
  const clash = existing.find((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase())

  return (
    <>
      <div className="field">
        <label htmlFor="wt-name">Tên buổi mẫu</label>
        <input
          id="wt-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="VD: Ngực · Tay sau A"
          autoFocus
        />
      </div>
      <p className="ws-hint">
        Mẫu chỉ nhớ bài và số set. Kg và rep lấy lại từ lần tập gần nhất mỗi khi dùng, lên tạ
        rồi thì mẫu vẫn đúng, không phải lưu lại.
      </p>
      <div className="list">
        {items.map((i) => (
          <div key={i.exerciseId} className="list-item compact">
            <span className="grow sb-ex">{exById.get(i.exerciseId)?.name}</span>
            <span className="ws-count">
              {i.sets}
              <small>set</small>
            </span>
          </div>
        ))}
      </div>
      <button
        className="btn primary full"
        disabled={!name.trim() || items.length === 0}
        onClick={() => {
          saveWorkoutTemplate({ id: clash?.id, name: name.trim(), mode, items })
          onDone()
        }}
      >
        {clash ? `Ghi đè mẫu “${clash.name}”` : 'Lưu buổi mẫu'}
      </button>
    </>
  )
}

// ---------------- chọn bài ----------------

function PickView({
  exercises,
  date,
  loggedIds,
  plannedIds,
  onPick,
  onCreate,
}: {
  exercises: Exercise[]
  date: string
  loggedIds: Set<string>
  plannedIds: Set<string>
  onPick: (id: string) => void
  onCreate: () => void
}) {
  const data = useData()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)

  const list = exercises
    .filter((ex) => matchesFilter(ex, filter))
    .filter((ex) => matchName(ex.name, query) || matchName(ex.note ?? '', query))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))

  return (
    <>
      <input
        placeholder="Tìm bài — gõ không dấu cũng được"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />

      <GroupFilter exercises={exercises} value={filter} onChange={setFilter} />

      {list.length === 0 ? (
        <p className="empty">Không có bài nào khớp.</p>
      ) : (
        <div className="list">
          {list.map((ex) => (
            <PickRow key={ex.id} data={data} ex={ex} date={date} onPick={onPick}>
              {LIFT_GROUP_LABELS[ex.group]}, {GEAR_LABELS[ex.gear].toLowerCase()}
              {loggedIds.has(ex.id)
                ? '. Đã tập trong buổi này'
                : plannedIds.has(ex.id) && '. Có trong buổi này'}
            </PickRow>
          ))}
        </div>
      )}

      <button className="sb-btn" onClick={onCreate}>
        + Tạo bài mới
      </button>
    </>
  )
}

/** Một bài để chọn: tên, dòng phụ (`children`) và mức tạ lần gần nhất. */
function PickRow({
  data,
  ex,
  date,
  onPick,
  children,
}: {
  data: AppData
  ex: Exercise
  date: string
  onPick: (id: string) => void
  children: ReactNode
}) {
  const last = lastSetsFor(data, ex.id, date)
  const top = last?.sets[0]
  return (
    <button className="list-item" onClick={() => onPick(ex.id)}>
      <span className="grow">
        <span className="sb-ex">{ex.name}</span>
        <span className="sb-sub">{children}</span>
      </span>
      {top ? (
        <span className="pick-last">
          {shortLoad(asLogged(ex, last), top)}
          <small>{shortDate(last!.date)}</small>
        </span>
      ) : (
        <span className="sb-sub">chưa tập</span>
      )}
    </button>
  )
}

/** Máy có người dùng: chọn bài khác cùng nhóm cơ, bài cũ rời kế hoạch. */
function SwapView({
  data,
  date,
  ex,
  done,
  left,
  options,
  onPick,
}: {
  data: AppData
  date: string
  ex: Exercise
  done: number
  left: number
  options: Exercise[]
  onPick: (id: string) => void
}) {
  return (
    <>
      <p className="ws-hint">
        {done > 0
          ? `Giữ ${done} set đã tick của ${ex.name}, tập ${left} set còn lại bằng bài khác.`
          : `Thay ${ex.name} bằng bài khác, ${left} set.`}
      </p>
      {options.length === 0 ? (
        <p className="empty">Không còn bài {LIFT_GROUP_LABELS[ex.group].toLowerCase()} nào khác.</p>
      ) : (
        <div className="list">
          {options.map((x) => (
            <PickRow key={x.id} data={data} ex={x} date={date} onPick={onPick}>
              {(x.subs ?? []).map((s) => SUB_LABELS[s]).join(', ') || LIFT_GROUP_LABELS[x.group]}
            </PickRow>
          ))}
        </div>
      )}
    </>
  )
}

// ---------------- nhập set ----------------

/** Dòng còn chữ chưa tick — thứ sẽ mất nếu app bị tắt mà không có bản nháp. */
const hasUnsaved = (rows: DraftRow[]) =>
  rows.some(
    (r) =>
      !r.done && (r.kg.trim() !== '' || r.reps.trim() !== '' || r.drops.length > 0),
  )

/**
 * Bảng nhập set. Set đang tập là một mảng màu tràn hai mép, kg và rep mỗi số một
 * dòng thật to, kèm số của đúng set đó lần trước để vượt. Các set khác gọn một dòng
 * "47,5 kg × 12", chạm để mở sửa. Tick xong thì mảng màu nhảy xuống set kế và đồng hồ
 * nghỉ chạy.
 *
 * Thẻ dựng dọc chứ không xếp hai cụm − số + trên một hàng: màn hẹp (máy bật chữ
 * to / phóng màn hình chỉ còn ~280px) từng bóp ô số bằng nút ±, cắt "47,5" thành "47,".
 */
function SetEditor({
  ex,
  date,
  planned,
  onDone,
  onEditExercise,
}: {
  ex: Exercise
  date: string
  planned?: LiftSet[]
  onDone: () => void
  onEditExercise: () => void
}) {
  const data = useData()
  const existing = (getDay(date, data).lifts ?? []).find((e) => e.exerciseId === ex.id)
  const bodyKg = data.settings.weightKg
  const body = isBodyweight(ex)
  const step = kgStepFor(ex)
  const last = useMemo(() => lastSetsFor(data, ex.id, date), [data, ex.id, date])
  const record = useMemo(
    () => priorBestE1rm(data, ex, date, bodyKg),
    [data, ex, date, bodyKg],
  )

  // Có nháp thì mở lại đúng những gì đang gõ dở; không thì dựng từ log / kế hoạch. Bài
  // thêm ngang giữa buổi cũng có mục tiêu nhỉnh hơn lần trước, như bài trong kế hoạch.
  const [rows, setRows] = useState<DraftRow[]>(
    () =>
      getDraft(date, ex.id)?.rows ??
      initialRows(existing?.sets ?? [], planned ?? [], targetSets(ex, last?.sets ?? [])),
  )
  const rowsRef = useRef(rows)
  const touched = useRef(false)
  // null = tự theo set đầu tiên chưa tick, -1 = gập hết, số = set người dùng chạm vào
  const [pick, setPick] = useState<number | null>(null)
  const [ask, setAsk] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const swipe = useSetSwipe({ onClaim: () => {} })
  const sort = useSetDrag({
    onLift: () => swipe.close(),
    onMove: (from, to) => {
      change((prev) => moveRow(prev, from, to))
      setPick(null)
    },
  })
  const focus = focusIndex(rows, pick)
  // Tick xong thì mảng màu nhảy xuống set kế: bài nhiều set phải cuộn theo cho thấy đủ.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!touched.current) return
    list.current?.querySelector('.set-card')?.scrollIntoView({ block: 'nearest' })
  }, [focus])
  const dragStyle = (i: number) => {
    const offset = sort.offsetOf(i)
    return offset === undefined ? undefined : { transform: `translateY(${offset}px)` }
  }
  const slideStyle = (i: number) => {
    const offset = swipe.offsetOf(i)
    if (offset === undefined) return undefined
    return {
      transform: `translateX(${offset}px)`,
      transition: swipe.isLive(i) ? 'none' : undefined,
    }
  }

  /**
   * Mọi thay đổi đi qua đây. Dòng đã tick là dữ liệu thật — sửa số hay bỏ tick
   * thì ghi vào log ngay, không đợi bấm Lưu. Tính từ ref chứ không từ updater
   * của setState: updater phải thuần, StrictMode gọi nó hai lần.
   */
  const change = (fn: (prev: DraftRow[]) => DraftRow[]) => {
    const prev = rowsRef.current
    const next = fn(prev)
    rowsRef.current = next
    touched.current = true
    setHint(null)
    swipe.close()
    setRows(next)
    const after = doneSets(next, body)
    if (JSON.stringify(after) !== JSON.stringify(doneSets(prev, body))) {
      setLiftEntry(date, ex.id, after)
    }
  }

  useEffect(() => {
    if (!touched.current) return
    if (hasUnsaved(rows)) {
      saveDraft({ date, mode: ex.mode, exerciseId: ex.id, exerciseName: ex.name, rows })
    } else {
      clearDraft(date, ex.id)
    }
  }, [rows, date, ex.id, ex.mode, ex.name])

  const patchRow = (i: number, patch: Partial<DraftRow>) =>
    change((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  // Sửa kg / rep thì các set bên dưới chưa tick, chưa sửa tay tự chép theo.
  const editField = (i: number, field: 'kg' | 'reps', value: string) =>
    change((prev) => editRowField(prev, i, field, value))

  const patchDrop = (i: number, j: number, patch: Partial<DraftRow['drops'][number]>) =>
    change((prev) =>
      prev.map((r, k) =>
        k === i ? { ...r, mine: true, drops: r.drops.map((d, m) => (m === j ? { ...d, ...patch } : d)) } : r,
      ),
    )

  const addDrop = (i: number) =>
    change((prev) =>
      prev.map((r, k) => {
        if (k !== i) return r
        const src = r.drops[r.drops.length - 1] ?? r
        const kg = suggestDropKg(parseKg(src.kg), step)
        return { ...r, mine: true, drops: [...r.drops, { kg: kg > 0 ? kgInput(kg) : '', reps: src.reps }] }
      }),
    )

  const removeDrop = (i: number, j: number) =>
    change((prev) =>
      prev.map((r, k) => (k === i ? { ...r, mine: true, drops: r.drops.filter((_, m) => m !== j) } : r)),
    )

  const removeRow = (i: number) => {
    change((prev) => prev.filter((_, k) => k !== i))
    setPick(null)
  }

  const toggleDone = (i: number) => {
    const r = rowsRef.current[i]
    if (!r.done && !isValidSet(rowToSet(r), body)) {
      setHint(
        body
          ? `Set ${i + 1}: điền số rep trước khi tick.`
          : `Set ${i + 1}: điền mức tạ và số rep trước khi tick.`,
      )
      // mở thẻ set đó ra — ô còn thiếu nằm ngay trước mắt
      setPick(i)
      return
    }
    patchRow(i, { done: !r.done })
    if (r.done) return
    // Tick xong: thẻ nhảy sang set kế, đồng hồ nghỉ chạy. Mở khoá âm thanh ngay
    // trong lần chạm này — iPhone chỉ cho phát tiếng từ cử chỉ của người dùng.
    setPick(null)
    primeAudio()
    startRest(ex.id, restSecFor(data, ex.id))
  }

  const sets = rows.map(rowToSet).filter((s) => isValidSet(s, body))
  const volume = sets.reduce((sum, s) => sum + setVolume(ex, s, existing?.bodyKg ?? bodyKg), 0)
  const best = sets.reduce((b, s) => Math.max(b, e1rm(ex, s, bodyKg)), 0)
  // Kỷ lục chỉ là kỷ lục khi set đã tick; số điền sẵn mới là mục tiêu.
  const doneBest = doneSets(rows, body).reduce((b, s) => Math.max(b, e1rm(ex, s, bodyKg)), 0)
  const isPr = doneBest > 0 && record > 0 && doneBest > record
  const wouldPr = best > 0 && record > 0 && best > record

  const pending = pendingIndexes(rows, body)
  // Bài ngoài kế hoạch đã có nháp: cũng phải có chỗ để bỏ đi.
  const started = touched.current || getDraft(date, ex.id) !== undefined
  const doneCount = doneSets(rows, body).length
  const allDone = doneCount > 0 && focus === -1 && pending.length === 0

  const finish = () => {
    clearDraft(date, ex.id)
    onDone()
  }

  const tickAllAndFinish = () => {
    change((prev) => tickRows(prev, pending))
    finish()
  }

  const kgUnit = body ? 'kg thêm' : ex.perSide ? 'kg/bên' : 'kg'
  const repUnit = ex.unilateral ? 'rep/bên' : 'rep'
  /** Bài thể trọng không đeo thêm gì thì đọc "tay không" thay cho "0 kg thêm". */
  const kgText = (kg: string) => {
    const t = kg.trim()
    if (body) return t === '' || parseKg(t) === 0 ? ['tay không', ''] : [`+${t}`, 'kg']
    return [t || '—', kgUnit]
  }

  /** Số của đúng set này lần trước: thứ phải vượt, nằm ngay trên ô đang nhập. */
  const lastNote = (i: number) => {
    if (!last) return 'Lần đầu tập bài này'
    const s = last.sets[i]
    return s
      ? `Lần trước ${shortLoad(asLogged(ex, last), s)}`
      : `Lần trước chỉ ${last.sets.length} set`
  }

  /** Set không mở: một dòng tóm tắt. Lúc đang bị nhấc lên kéo, dòng này cũng là hình được kéo. */
  const line = (r: DraftRow, i: number) => {
    const [kgVal, kgU] = kgText(r.kg)
    const drops = r.drops.filter((d) => d.kg.trim() !== '' || d.reps.trim() !== '')
    return (
      <div className="set-line">
        <button
          className="set-num num"
          aria-label={`Set ${i + 1}: chạm để sửa, giữ rồi kéo để đổi thứ tự, lướt trái để xoá`}
          {...sort.indexProps(i)}
          onClick={() => {
            if (sort.takeClick()) setPick(i)
          }}
        >
          {i + 1}
        </button>
        <button className="set-sum" aria-label={`Sửa set ${i + 1}`} onClick={() => setPick(i)}>
          <span className="set-main num">
            <span className="set-val">
              {kgVal}
              {kgU && <small>{kgU}</small>}
            </span>
            <span className="set-x">×</span>
            <span className="set-val">
              {r.reps.trim() || '—'}
              <small>{repUnit}</small>
            </span>
          </span>
          {drops.length > 0 && (
            <span className="set-drops num">
              <IconArrowDown className="ico" />
              {drops.map((d) => `${d.kg.trim() || '—'}×${d.reps.trim() || '—'}`).join('  ·  ')}
            </span>
          )}
        </button>
        <button
          className="set-check"
          aria-pressed={r.done}
          aria-label={r.done ? `Bỏ tick set ${i + 1}` : `Tick set ${i + 1} là đã xong`}
          onClick={() => toggleDone(i)}
        >
          <IconCheck className="ico" />
        </button>
      </div>
    )
  }

  /** Set đang mở: thẻ lớn. */
  const card = (r: DraftRow, i: number) => (
    <div className="set-card">
      <div className="set-card-head">
        <button
          className="set-num num"
          aria-label={`Set ${i + 1}: chạm để thu gọn, giữ rồi kéo để đổi thứ tự`}
          {...sort.indexProps(i)}
          onClick={() => {
            if (sort.takeClick()) setPick(-1)
          }}
        >
          {i + 1}
        </button>
        <span className="set-card-title">
          Set {i + 1}
          {r.done && ', đã xong'}
          <span>{lastNote(i)}</span>
        </span>
        <button className="set-drop" onClick={() => addDrop(i)}>
          <IconArrowDown className="ico" />
          Drop
        </button>
      </div>
      <Stepper
        value={r.kg}
        step={step}
        unit={kgUnit}
        label={`mức tạ set ${i + 1}`}
        onChange={(v) => editField(i, 'kg', v)}
      />
      <Stepper
        value={r.reps}
        step={1}
        integer
        unit={repUnit}
        label={`rep set ${i + 1}`}
        onChange={(v) => editField(i, 'reps', v)}
      />
      {r.drops.map((d, j) => (
        <div key={j} className="drop-line">
          <IconArrowDown className="ico drop-arrow" />
          <label className="drop-field">
            <input
              inputMode="decimal"
              placeholder="0"
              aria-label={`mức tạ nấc drop ${j + 1} của set ${i + 1}`}
              value={d.kg}
              onChange={(e) => patchDrop(i, j, { kg: e.target.value })}
            />
            <span>{ex.perSide ? 'kg/bên' : 'kg'}</span>
          </label>
          <span className="drop-x">×</span>
          <label className="drop-field">
            <input
              inputMode="numeric"
              placeholder="0"
              aria-label={`rep nấc drop ${j + 1} của set ${i + 1}`}
              value={d.reps}
              onChange={(e) => patchDrop(i, j, { reps: e.target.value })}
            />
            <span>rep</span>
          </label>
          <button
            className="drop-del"
            aria-label={`Xoá nấc drop ${j + 1} của set ${i + 1}`}
            onClick={() => removeDrop(i, j)}
          >
            <IconX className="ico" />
          </button>
        </div>
      ))}
      <button className="set-done" onClick={() => toggleDone(i)}>
        {r.done ? (
          'Bỏ tick set này'
        ) : (
          <>
            <IconCheck className="ico" />
            Xong set {i + 1}
          </>
        )}
      </button>
    </div>
  )

  return (
    <>
      <LastNote note={lastExerciseNote(data, ex.id, date)} />

      <div className="set-list" ref={list} data-dragging={sort.drag ? true : undefined}>
        {rows.map((r, i) => {
          const lifted = sort.drag?.from === i
          return (
            <div
              key={i}
              ref={sort.blockRef(i)}
              className="set-block"
              data-done={r.done || undefined}
              data-lifted={lifted || undefined}
              style={dragStyle(i)}
            >
              <div
                className="set-swipe"
                data-active={swipe.offsetOf(i) !== undefined || undefined}
                data-open={swipe.isOpen(i) || undefined}
              >
                {swipe.offsetOf(i) !== undefined && (
                  <button
                    className="set-trash"
                    aria-label={`Xoá set ${i + 1}`}
                    onClick={() => removeRow(i)}
                  >
                    <IconTrash className="ico" />
                  </button>
                )}
                <div className="set-slide" style={slideStyle(i)} {...swipe.slideProps(i)}>
                  {i === focus && !lifted ? card(r, i) : line(r, i)}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {hint && (
        <p className="ws-hint warn" role="alert">
          {hint}
        </p>
      )}

      <button
        className="sb-btn"
        onClick={() => {
          change((prev) => {
            const tail = prev[prev.length - 1]
            // set mới chép mức tạ và rep của set cuối — hiệp sau thường giữ nguyên
            return [
              ...prev,
              { kg: tail?.kg ?? '', reps: tail?.reps ?? '', done: false, drops: [], mine: true },
            ]
          })
          setPick(null)
        }}
      >
        + Thêm set
      </button>

      <dl className="figs">
        <div>
          <dt>Set</dt>
          <dd>{n(sets.length)}</dd>
        </div>
        <div>
          <dt>{body ? 'Khối lượng' : 'Tổng tạ'}</dt>
          <dd>
            {n(Math.round(volume))}
            <small>kg</small>
          </dd>
        </div>
        <div>
          <dt>{body ? 'Rep' : '1RM ước tính'}</dt>
          <dd>
            {body
              ? n(sets.reduce((sum, s) => sum + setReps(s), 0))
              : best > 0
                ? n(best, 1)
                : '—'}
            {!body && best > 0 && <small>kg</small>}
          </dd>
        </div>
      </dl>
      {isPr ? (
        <p className="ws-hint pr">
          Kỷ lục mới, hơn mức tốt nhất trước đó {n(doneBest - record, 1)} kg.
        </p>
      ) : (
        wouldPr && (
          <p className="ws-hint">
            Đạt mức này là kỷ lục mới, hơn {n(best - record, 1)} kg.
          </p>
        )
      )}

      {ask ? (
        <div className="ws-ask">
          <p>Còn {pending.length} set đã điền nhưng chưa tick.</p>
          <button className="sb-btn main" data-tone={ex.mode} onClick={finish}>
            Chỉ giữ {doneCount} set đã tick
          </button>
          <button className="sb-btn" onClick={tickAllAndFinish}>
            Tick hết và lưu {doneCount + pending.length} set
          </button>
          <button className="sb-btn" onClick={() => setAsk(false)}>
            Quay lại
          </button>
        </div>
      ) : (
        <button
          // Tick hết rồi thì rời bài là việc kế tiếp, nút mới lên màu.
          className={`sb-btn${allDone ? ' main' : ''}`}
          data-tone={allDone ? ex.mode : undefined}
          disabled={doneCount === 0 && pending.length === 0}
          onClick={() => {
            if (pending.length === 0) finish()
            else if (doneCount === 0) tickAllAndFinish()
            else setAsk(true)
          }}
        >
          {doneCount === 0
            ? pending.length > 0
              ? `Tick hết và lưu ${pending.length} set`
              : 'Lưu'
            : `Xong bài, ${doneCount} set`}
        </button>
      )}

      <NoteField
        label="Ghi chú bài này"
        placeholder="VD: ghế số 4, tay cầm hẹp"
        value={getDay(date, data).exNotes?.[ex.id] ?? ''}
        onSave={(text) => setExerciseNote(date, ex.id, text)}
      />

      <div className="ws-links">
        <button onClick={onEditExercise}>Sửa bài</button>
        {(existing || planned || started) && (
          <button
            className="danger"
            onClick={() => {
              setLiftEntry(date, ex.id, [])
              clearPlan(date, [ex.id])
              clearDraft(date, ex.id)
              setExerciseNote(date, ex.id, '')
              onDone()
            }}
          >
            Bỏ bài này khỏi buổi tập
          </button>
        )}
      </div>
    </>
  )
}
