import { useEffect, useMemo, useState } from 'react'
import { ExerciseForm } from '../components/ExerciseForm'
import { ExerciseList } from '../components/ExerciseList'
import { LiftSession } from '../components/LiftSession'
import { Roll } from '../components/Opening'
import { Page } from '../components/Page'
import { ProgressSheet } from '../components/ProgressSheet'
import { RunProgress } from '../components/RunProgress'
import { ScoreFoot, useTone } from '../components/Scoreboard'
import { SessionReview } from '../components/SessionReview'
import { Sheet } from '../components/Sheet'
import { Strength } from '../components/Strength'
import { ModeTabs, type TrainMode } from '../components/TrainBoard'
import type { LiftDraft } from '../lib/draft'
import { dayLabel, n, shiftDate, shortDate } from '../lib/format'
import { useData } from '../lib/hooks'
import { asLogged, isSessionLocked, liftDates, stalledLifts, summarize } from '../lib/lift'
import { dateKey } from '../lib/dates'
import { sessionGroups } from '../lib/muscles'
import { activeExercises, exerciseMap, getDay, setLiftDone } from '../lib/storage'
import { shortLoad, workoutTitle } from '../lib/today'
import type { Exercise, LiftMode } from '../lib/types'

export function Training({
  onOpenDay,
  resume,
  onResumed,
}: {
  onOpenDay: (date: string) => void
  /** bản nháp người dùng vừa chọn "Tiếp tục" lúc mở app */
  resume?: LiftDraft | null
  onResumed?: () => void
}) {
  const [sub, setSub] = useState<TrainMode>(resume?.mode ?? 'gym')

  useEffect(() => {
    if (resume) setSub(resume.mode)
  }, [resume])

  useTone(sub)

  return (
    <div className="today train" data-tone={sub}>
      <ModeTabs active={sub} onSelect={setSub} />
      {sub === 'run' ? (
        <RunProgress onOpenDay={onOpenDay} />
      ) : (
        <LiftModeView
          key={sub}
          mode={sub}
          resume={resume?.mode === sub ? resume : null}
          onResumed={onResumed}
        />
      )}
    </div>
  )
}

function LiftModeView({
  mode,
  resume,
  onResumed,
}: {
  mode: LiftMode
  resume: LiftDraft | null
  onResumed?: () => void
}) {
  const data = useData()
  const today = dateKey()
  const day = getDay(today, data)
  const exById = useMemo(() => exerciseMap(data), [data])

  const [session, setSession] = useState<{ date: string; exerciseId?: string } | null>(null)
  const [review, setReview] = useState<string | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const [editing, setEditing] = useState<Exercise | null>(null)
  const [creating, setCreating] = useState(false)
  const [progress, setProgress] = useState<Exercise | null>(null)

  // Buổi đã chốt thì bấm vào chỉ xem tổng kết; buổi còn mở thì vào thẳng trang sửa.
  const openDate = (date: string) => {
    if (isSessionLocked(data.days[date], mode, exById, today)) setReview(date)
    else setSession({ date })
  }

  // Nhận bản nháp một lần rồi báo lại cho App — mở thẳng bảng nhập set đang dở.
  useEffect(() => {
    if (!resume) return
    setSession({ date: resume.date, exerciseId: resume.exerciseId })
    onResumed?.()
  }, [resume, onResumed])

  // Buổi hôm nay chỉ tính phần thuộc đúng chế độ đang xem.
  const belongs = (e: { exerciseId: string }) => exById.get(e.exerciseId)?.mode === mode
  const started = (day.lifts ?? []).some(belongs) || (day.plan ?? []).some(belongs)
  const locked = isSessionLocked(day, mode, exById, today)

  return (
    <>
      <Strength mode={mode}>
        {/* Buổi hôm nay còn mở thì chưa tính: mới tick set nhẹ đầu tiên đã báo chững là sai. */}
        <Stalled mode={mode} end={locked ? today : shiftDate(today, -1)} onOpen={setProgress} />
        <SessionHistory mode={mode} onOpen={openDate} />
      </Strength>

      <ScoreFoot>
        {locked ? (
          <button className="sb-btn main" onClick={() => setReview(today)}>
            Xem buổi hôm nay
          </button>
        ) : (
          <button
            className="sb-btn main"
            data-tone={mode}
            onClick={() => setSession({ date: today })}
          >
            {started ? 'Tập tiếp' : mode === 'gym' ? 'Tập gym' : 'Tập calisthenic'}
          </button>
        )}
        <button className="sb-btn" onClick={() => setBrowsing(true)}>
          Các bài
        </button>
      </ScoreFoot>

      {browsing && (
        <Page
          title="Danh sách bài"
          onBack={() => setBrowsing(false)}
          action={
            <button className="sb-btn small" onClick={() => setCreating(true)}>
              Thêm bài
            </button>
          }
        >
          <ExerciseList mode={mode} onOpen={setEditing} onProgress={setProgress} />
        </Page>
      )}

      {review && (
        <SessionReview
          date={review}
          mode={mode}
          onClose={() => setReview(null)}
          onEdit={() => {
            // Hôm nay: bỏ dấu chốt, sửa xong bấm Hoàn thành lại. Ngày đã qua tự chốt lại.
            setLiftDone(review, mode, false)
            setSession({ date: review })
            setReview(null)
          }}
        />
      )}

      {session && (
        <LiftSession
          key={`${session.date}-${session.exerciseId ?? ''}`}
          date={session.date}
          mode={mode}
          initialExerciseId={session.exerciseId}
          onClose={() => setSession(null)}
        />
      )}

      {progress && <ProgressSheet ex={progress} onClose={() => setProgress(null)} />}

      {(editing || creating) && (
        <Sheet
          title={editing ? 'Sửa bài tập' : 'Bài tập mới'}
          onClose={() => {
            setEditing(null)
            setCreating(false)
          }}
        >
          <ExerciseForm
            key={editing?.id ?? 'new'}
            existing={editing ?? undefined}
            defaultGroup={editing?.group ?? (mode === 'calisthenic' ? 'back' : 'chest')}
            mode={mode}
            onDone={() => {
              setEditing(null)
              setCreating(false)
            }}
            onCancel={() => {
              setEditing(null)
              setCreating(false)
            }}
          />
        </Sheet>
      )}
    </>
  )
}

const STALL_SHOWN = 4

/** Bài tập đều mà mấy buổi liền không vượt mức tốt nhất. Không có bài nào thì ẩn hẳn. */
function Stalled({
  mode,
  end,
  onOpen,
}: {
  mode: LiftMode
  end: string
  onOpen: (ex: Exercise) => void
}) {
  const data = useData()
  const [all, setAll] = useState(false)
  const stalls = useMemo(
    () =>
      stalledLifts(
        data,
        activeExercises(data).filter((ex) => ex.mode === mode),
        end,
        data.settings.weightKg,
      ),
    [data, mode, end],
  )
  if (stalls.length === 0) return null

  return (
    <section>
      <div className="log-head">
        <h2>Đang chững lại</h2>
        <span>
          <Roll>{`${stalls.length} bài`}</Roll>
        </span>
      </div>
      <p className="today-hint">
        Thử thêm một set, đổi khoảng rep, hoặc đổi sang bài tương tự vài tuần.
      </p>
      {(all ? stalls : stalls.slice(0, STALL_SHOWN)).map(({ ex, sessions, best, set }) => (
        <button key={ex.id} className="log-row" onClick={() => onOpen(ex)}>
          <span>
            <span className="sb-ex">{ex.name}</span>
            <span className="sb-sub">
              Tốt nhất {shortLoad(asLogged(ex, best.entry), set)}, {shortDate(best.date)}
            </span>
          </span>
          <span className="log-num">
            <Roll>{String(sessions)}</Roll>
            <small> buổi chưa tăng</small>
          </span>
        </button>
      ))}
      {!all && stalls.length > STALL_SHOWN && (
        <button className="log-more" onClick={() => setAll(true)}>
          Xem thêm {stalls.length - STALL_SHOWN} bài
        </button>
      )}
    </section>
  )
}

const PAGE = 6

/** Các buổi đã tập, mới nhất trước. Bấm vào để xem tổng kết kèm từng bài (buổi đã chốt) hoặc mở sửa tiếp. */
function SessionHistory({ mode, onOpen }: { mode: LiftMode; onOpen: (date: string) => void }) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])
  const today = dateKey()
  const [limit, setLimit] = useState(PAGE)
  const dates = useMemo(
    () => liftDates(data, mode, exById).reverse(),
    [data, mode, exById],
  )

  if (dates.length === 0) return null

  return (
    <section>
      <div className="log-head">
        <h2>Các buổi đã tập</h2>
        <span>
          <Roll>{`${dates.length} buổi`}</Roll>
        </span>
      </div>
      {dates.slice(0, limit).map((date) => {
        const day = data.days[date]
        const entries = (day?.lifts ?? []).filter((e) => exById.get(e.exerciseId)?.mode === mode)
        const s = summarize(entries, exById, data.settings.weightKg)
        const open = !isSessionLocked(day, mode, exById, today)
        return (
          <button key={date} className="log-row" onClick={() => onOpen(date)}>
            <span>
              <span className="sb-ex">{workoutTitle(sessionGroups(entries, exById))}</span>
              <span className="sb-sub">
                {dayLabel(date)}, {s.exercises} bài, {s.sets} set{open ? ', đang dở' : ''}
              </span>
            </span>
            <span className="log-num">
              <Roll>{n(s.volume)}</Roll>
              <small> kg</small>
            </span>
          </button>
        )
      })}
      {dates.length > limit && (
        <button className="log-more" onClick={() => setLimit((l) => l + PAGE * 2)}>
          Xem thêm {Math.min(PAGE * 2, dates.length - limit)} buổi
        </button>
      )}
    </section>
  )
}
