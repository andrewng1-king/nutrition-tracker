import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { dateKey } from '../lib/dates'
import { clearDrafts, draftStore } from '../lib/draft'
import { n, shortDate, weekday } from '../lib/format'
import { useData } from '../lib/hooks'
import {
  entryVolume,
  isBodyweight,
  sessionPrs,
  shortSet,
  summarize,
  volumeShort,
} from '../lib/lift'
import {
  GROUP_COLOR,
  LIFT_GROUP_LABELS,
  groupVolumes,
  subColor,
  subKeyLabel,
  type GroupVolume,
} from '../lib/muscles'
import { clearRest } from '../lib/rest'
import { doneSets, openDrafts } from '../lib/setRows'
import {
  clearPlan,
  exerciseMap,
  getDay,
  setLiftDone,
  setLiftEntry,
  setWorkoutNote,
} from '../lib/storage'
import { flushSync, type SaveResult } from '../lib/sync'
import type { LiftGroup, LiftMode } from '../lib/types'
import { beatNote, sessionToBeat, workoutName } from '../lib/today'
import { walkLabel } from '../lib/walk'
import { IconCheck } from './icons'
import { NoteField } from './Note'
import { Popup } from './Popup'
import { Roll, useOpening } from './Opening'
import { ScoreNumber } from './Scoreboard'

/** 'start' = không có gì phải hỏi, dọn dẹp rồi quay luôn */
type Step = 'confirm' | 'start' | 'saving' | 'done'

/** Vòng quay tối thiểu — lưu trên máy xong tức thì, loading nháy một cái trông như lỗi. */
const MIN_SPIN_MS = 700

/**
 * Bấm "Hoàn thành buổi tập": hỏi từng bài còn set chưa tick, dọn kế hoạch, đẩy
 * lên Supabase (vòng quay chờ đúng lượt đồng bộ đó), rồi hiện dấu tick và tổng
 * kết buổi.
 */
export function FinishSession({
  date,
  mode,
  onCancel,
  onDone,
}: {
  date: string
  mode: LiftMode
  onCancel: () => void
  /** đóng popup và đóng luôn trang buổi tập */
  onDone: () => void
}) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])

  // Chụp lại phần chưa tick lúc mở popup — nháp không đổi trong lúc popup đang mở.
  const [drafts] = useState(() => openDrafts(draftStore.get(), date, mode, exById))
  // Chỉ hỏi về set tự nhập. Set app điền sẵn mà không tick là set không tập, bỏ luôn.
  const unticked = drafts.filter((d) => d.pending.length > 0)
  // Bài người dùng xác nhận là đã tập. Mặc định không bài nào: set chưa tập mà lưu
  // nhầm thì hỏng kỷ lục và mục tiêu buổi sau, bỏ nhầm thì chỉ phải chạm một cái.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const toggleKept = (id: string) => {
    const next = new Set(kept)
    if (!next.delete(id)) next.add(id)
    setKept(next)
  }
  const day = getDay(date, data)
  const inMode = (id: string) => exById.get(id)?.mode === mode
  const lifts = (day.lifts ?? []).filter((e) => inMode(e.exerciseId))
  const plan = (day.plan ?? []).filter((p) => inMode(p.exerciseId))
  const unplayed = plan.filter(
    (p) =>
      !lifts.some((e) => e.exerciseId === p.exerciseId) &&
      !unticked.some((d) => d.ex.id === p.exerciseId),
  )

  const needsConfirm = unticked.length > 0 || unplayed.length > 0
  const [step, setStep] = useState<Step>(needsConfirm ? 'confirm' : 'start')
  const [synced, setSynced] = useState<SaveResult>('local')

  const save = () => {
    for (const { ex, kept: rows } of unticked) {
      if (kept.has(ex.id)) setLiftEntry(date, ex.id, doneSets(rows, isBodyweight(ex)))
    }
    // Set đã tick đã nằm trong log từ lúc tick — nháp chỉ còn phần bị bỏ.
    clearDrafts(
      date,
      drafts.map((d) => d.ex.id),
    )
    // Buổi đã xong thì kế hoạch hết việc: bài chưa tập không còn treo "kế hoạch".
    if (plan.length > 0) clearPlan(date, plan.map((p) => p.exerciseId))
    // Chốt buổi: từ giờ bấm vào chỉ xem tổng kết, muốn sửa phải mở lại có xác nhận.
    setLiftDone(date, mode, true)
    // hết buổi thì không còn hiệp nào để nghỉ chờ
    clearRest()
    setStep('saving')
  }

  useEffect(() => {
    if (step === 'start') save()
    if (step !== 'saving') return
    let alive = true
    const wait = new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS))
    void Promise.all([flushSync(), wait]).then(([result]) => {
      if (!alive) return
      setSynced(result)
      setStep('done')
    })
    return () => {
      alive = false
    }
  }, [step])

  const keptSets = unticked.reduce((sum, d) => sum + (kept.has(d.ex.id) ? d.pending.length : 0), 0)

  const close = step === 'done' ? onDone : step === 'confirm' ? onCancel : () => {}

  return (
    <Popup label="Hoàn thành buổi tập" onClose={close} tone={mode}>
      {step === 'confirm' && (
        <>
          {unticked.length > 0 ? (
            <>
              <p className="pop-title">Bài nào bạn đã tập?</p>
              <p className="pop-text">
                {unticked.length === 1 ? 'Bài này' : `${unticked.length} bài này`} còn set chưa
                tick. Chọn bài đã tập để lưu, không chọn thì các set đó bị bỏ.
              </p>
              <div className="left-list">
                {unticked.map(({ ex, done, pending }) => (
                  <button
                    key={ex.id}
                    className="left-row"
                    role="checkbox"
                    aria-checked={kept.has(ex.id)}
                    onClick={() => toggleKept(ex.id)}
                  >
                    <span className="grow">
                      <span className="sb-ex">{ex.name}</span>
                      <span className="ws-sets num">
                        {pending.map((s) => shortSet(s)).join('  ·  ')}
                      </span>
                      <span className="sb-sub">
                        {kept.has(ex.id) ? 'Lưu' : 'Bỏ'} {pending.length} set chưa tick
                        {done > 0 && `, giữ ${done} set đã tick`}
                      </span>
                    </span>
                    <span className="set-check">
                      <IconCheck className="ico" />
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="pop-title">Còn bài chưa tập</p>
          )}
          {unplayed.length > 0 && (
            <p className="pop-text">
              Chưa tập, sẽ bỏ khỏi kế hoạch:{' '}
              {unplayed.map((p) => exById.get(p.exerciseId)?.name).join(', ')}.
            </p>
          )}
          {/* Chưa tick set nào thì phải chọn ít nhất một bài, không thì chẳng có gì để lưu. */}
          <button
            className="btn primary full"
            disabled={lifts.length === 0 && kept.size === 0}
            onClick={save}
          >
            {keptSets > 0
              ? `Lưu thêm ${keptSets} set và hoàn thành`
              : unticked.length > 0 && lifts.length > 0
                ? 'Chỉ lưu set đã tick'
                : 'Hoàn thành'}
          </button>
          <button className="btn full" onClick={onCancel}>
            Quay lại
          </button>
        </>
      )}

      {(step === 'start' || step === 'saving') && (
        <>
          <div className="finish-mark" role="status" aria-label="Đang lưu buổi tập">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="28" fill="none" stroke="#2b312a" strokeWidth="5" />
              <circle
                className="finish-spin"
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke="var(--tone)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="44 132"
              />
            </svg>
          </div>
          <p className="pop-text">
            Đang lưu…
          </p>
        </>
      )}

      {step === 'done' && (
        <SessionSummary
          date={date}
          mode={mode}
          heading={synced === 'unsaved' ? 'Chưa lưu được trên máy' : 'Đã lưu buổi tập'}
          synced={synced}
        >
          <button className="btn primary full" onClick={onDone}>
            Xong
          </button>
        </SessionSummary>
      )}
    </Popup>
  )
}

/**
 * Tổng kết một buổi: bảng điểm với tổng tạ và câu so với buổi trước, rồi số bài / set /
 * rep, kỷ lục, volume theo nhóm cơ. Dùng chung cho lúc vừa lưu và lúc mở lại buổi đã chốt —
 * `children` là hàng nút ở cuối.
 *
 * Vừa lưu (`heading`): có dấu tick xác nhận. Mở lại buổi cũ (`details`): không
 * cần xác nhận gì nữa, thay bằng danh sách từng bài và các set đã tập.
 */
export function SessionSummary({
  date,
  mode,
  heading,
  details,
  synced,
  children,
}: {
  date: string
  mode: LiftMode
  heading?: string
  details?: boolean
  synced?: SaveResult
  children: ReactNode
}) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])
  const bodyKg = data.settings.weightKg
  const day = getDay(date, data)
  const lifts = (day.lifts ?? []).filter((e) => exById.get(e.exerciseId)?.mode === mode)
  const walk = mode === 'gym' ? day.walk : undefined
  const total = summarize(lifts, exById, bodyKg)
  const beat = sessionToBeat(data, mode, date, lifts, exById)
  const prs = sessionPrs(data, date, lifts, exById, bodyKg)
  const groups = groupVolumes(lifts, exById, (ex, e) => entryVolume(ex, e, bodyKg))
  const [open, setOpen] = useState<LiftGroup | null>(null)

  return (
    <>
      <header className="sum" data-tone={mode} data-unsaved={synced === 'unsaved' || undefined}>
        {heading && (
          <p className="sum-head">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <circle
                className="finish-circle"
                cx="32"
                cy="32"
                r="28"
                transform="rotate(-90 32 32)"
              />
              <path
                className="finish-tick"
                d={synced === 'unsaved' ? 'M32 19v17M32 45v.5' : 'm20 33 8 8 16-17'}
              />
            </svg>
            {heading}
          </p>
        )}
        <h2 className="sum-title">{workoutName(data, mode, lifts, exById)}</h2>
        <p className="sum-date">
          {weekday(date)} {shortDate(date)}
          {synced === 'pending' && ', lưu trên máy, sẽ đồng bộ khi có mạng'}
          {synced === 'unsaved' && '. Đừng đóng app, hãy thử lưu lại.'}
        </p>
        <ScoreNumber value={n(Math.round(total.volume))} unit="kg" />
        <p className="sb-note">{beatNote(beat, mode, date < dateKey(), 'done')}</p>
      </header>

      <div className="finish-stats">
        {heading ? (
          <NoteField
            label="Ghi chú buổi tập"
            placeholder="VD: đau vai phải, ngủ ít"
            value={day.liftNotes?.[mode] ?? ''}
            onSave={(text) => setWorkoutNote(date, mode, text)}
          />
        ) : (
          day.liftNotes?.[mode] && <p className="note-text">{day.liftNotes[mode]}</p>
        )}
        <dl className="figs">
          <div>
            <dt>Bài</dt>
            <dd>{n(total.exercises)}</dd>
          </div>
          <div>
            <dt>Set</dt>
            <dd>{n(total.sets)}</dd>
          </div>
          <div>
            <dt>Rep</dt>
            <dd>{n(total.reps)}</dd>
          </div>
        </dl>

        {details && lifts.length > 0 && (
          <div className="finish-block">
            <h3>{lifts.length} bài</h3>
            {lifts.map((e) => {
              const ex = exById.get(e.exerciseId)
              if (!ex) return null
              return (
                <div key={e.id} className="finish-ex">
                  <div className="between">
                    <span className="sb-ex">{ex.name}</span>
                    <span className="fin-num">
                      <Roll>{n(Math.round(entryVolume(ex, e, bodyKg)))}</Roll>
                      <small>kg</small>
                    </span>
                  </div>
                  <span className="ws-sets num">{e.sets.map((set) => shortSet(set)).join('  ·  ')}</span>
                  {day.exNotes?.[ex.id] && <p className="note-text">{day.exNotes[ex.id]}</p>}
                </div>
              )
            })}
          </div>
        )}

        {walk && (
          <div className="finish-block">
            <h3>Đi bộ dốc</h3>
            <div className="between">
              <span className="sb-sub">{walkLabel(walk)}</span>
              <span className="fin-num">
                <Roll>{n(walk.burnKcal)}</Roll>
                <small>kcal</small>
              </span>
            </div>
          </div>
        )}

        {prs.length > 0 && (
          <div className="finish-block">
            <h3>{prs.length} kỷ lục 1RM mới</h3>
            {prs.map((p) => (
              <div key={p.ex.id} className="between">
                <span className="sb-ex">{p.ex.name}</span>
                <span className="fin-num">
                  <small className="up">
                    <Roll>{`+${n(p.best - p.prior, 1)}`}</Roll>
                  </small>
                  <Roll>{n(p.best, 1)}</Roll>
                  <small>kg</small>
                </span>
              </div>
            ))}
          </div>
        )}

        {groups.length > 0 && (
          <div className="finish-block">
            <h3>Volume theo nhóm cơ</h3>
            {groups.map((g) => (
              <GroupRow
                key={g.group}
                g={g}
                max={groups[0].volume}
                open={open === g.group}
                onToggle={() => setOpen(open === g.group ? null : g.group)}
              />
            ))}
          </div>
        )}

        <div className="sum-foot">{children}</div>
      </div>
    </>
  )
}

/** Một dòng nhóm cơ: thanh dài theo volume, chia màu theo nhóm phụ. Bấm để xem số từng phần. */
function GroupRow({
  g,
  max,
  open,
  onToggle,
}: {
  g: GroupVolume
  max: number
  open: boolean
  onToggle: () => void
}) {
  const width = max > 0 ? (g.volume / max) * 100 : 0
  const bar = useOpening<HTMLButtonElement>('stretch', '.group-bar > span')
  return (
    <>
      <button className="group-row" ref={bar} aria-expanded={open} onClick={onToggle}>
        <span className="truncate">{LIFT_GROUP_LABELS[g.group]}</span>
        <span className="group-bar">
          <span style={{ display: 'flex', width: `${width}%` }}>
            {g.subs.map((s) => (
              <i
                key={s.key}
                style={{
                  width: `${(s.volume / g.volume) * 100}%`,
                  background: g.subs.length > 1 ? subColor(g.group, s.key) : GROUP_COLOR[g.group],
                }}
              />
            ))}
          </span>
        </span>
        <span className="fin-num">
          <Roll>{volumeShort(g.volume)}</Roll>
          <small>kg</small>
        </span>
      </button>
      {open && (
        <div className="group-subs">
          {g.subs.map((s) => (
            <span key={s.key} className="row" style={{ gap: 5 }}>
              <i className="swatch" style={{ background: subColor(g.group, s.key) }} />
              {subKeyLabel(s.key)} {volumeShort(s.volume)}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
