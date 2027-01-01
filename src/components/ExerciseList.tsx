import { useMemo, useState } from 'react'
import { matchName, shortDate } from '../lib/format'
import { useData, usePref } from '../lib/hooks'
import { asLogged, GEAR_LABELS, lastChange, lastSetsFor, setLabel } from '../lib/lift'
import { dateKey } from '../lib/dates'
import { LIFT_GROUPS, LIFT_GROUP_LABELS } from '../lib/muscles'
import { allExercises, restoreExercise } from '../lib/storage'
import type { Exercise, LiftMode } from '../lib/types'
import { DeleteExercises } from './DeleteExercises'
import { Delta } from './Delta'
import { GroupFilter, NO_FILTER, matchesFilter } from './GroupFilter'
import { IconCheck } from './icons'

/**
 * Danh sách bài tập của một chế độ, nằm trong trang riêng. Bấm tên để sửa
 * tên/quy ước kg, bấm con số % bên phải để xem biểu đồ tiến bộ. Việc nhập set
 * nằm ở LiftSession.
 *
 * Con số % là buổi gần nhất so với buổi trước đó. Một công tắc chung cho cả danh
 * sách chọn đo bằng 1RM ước tính (khoẻ lên chưa) hay volume (làm nhiều việc hơn
 * chưa) — mỗi dòng chỉ một số cho dễ lướt.
 *
 * "Xoá bớt" đổi cả danh sách sang chế độ tick chọn để dọn nhiều bài một lượt. Bài
 * đã xoá nằm gọn ở cuối trang, bấm là lấy lại.
 */
export function ExerciseList({
  mode,
  onOpen,
  onProgress,
}: {
  mode: LiftMode
  onOpen: (ex: Exercise) => void
  onProgress: (ex: Exercise) => void
}) {
  const data = useData()
  const today = dateKey()
  const bodyKg = data.settings.weightKg
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)
  const [metric, setMetric] = usePref<'e1rm' | 'volume'>('ex-metric', 'e1rm', ['e1rm', 'volume'])

  /** `null` = đang xem bình thường; có tập hợp = đang chọn bài để xoá */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  const [confirming, setConfirming] = useState(false)

  const [inMode, deleted] = useMemo(() => {
    const all = allExercises(data).filter((ex) => ex.mode === mode)
    return [all.filter((ex) => !ex.deleted), all.filter((ex) => ex.deleted)]
  }, [data, mode])
  const toDelete = inMode.filter((ex) => picked?.has(ex.id))
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const list = useMemo(
    () =>
      inMode
        .filter((ex) => matchesFilter(ex, filter))
        // khớp cả tên tiếng Anh lẫn ghi chú tiếng Việt, gõ không dấu vẫn ra
        .filter((ex) => matchName(ex.name, query) || matchName(ex.note ?? '', query))
        .sort(
          (a, b) =>
            LIFT_GROUPS.indexOf(a.group) - LIFT_GROUPS.indexOf(b.group) ||
            a.name.localeCompare(b.name, 'en'),
        ),
    [inMode, filter, query],
  )

  const changes = useMemo(
    () => new Map(list.map((ex) => [ex.id, lastChange(data, ex, bodyKg)])),
    [list, data, bodyKg],
  )

  return (
    <>
      <input
        placeholder="Tìm bài — gõ tiếng Anh hoặc tiếng Việt, không dấu cũng được"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <GroupFilter exercises={inMode} value={filter} onChange={setFilter} />

      <div className="between">
        <span className="muted">
          {picked ? 'Chọn những bài không tập nữa' : `${inMode.length} bài`}
        </span>
        <button className="btn sm" onClick={() => setPicked(picked ? null : new Set())}>
          {picked ? 'Huỷ' : 'Xoá bớt'}
        </button>
      </div>

      <div className="between" hidden={picked !== null}>
        <span className="dim">So với lần tập trước</span>
        <div className="seg sm" style={{ width: 170 }}>
          <button aria-pressed={metric === 'e1rm'} onClick={() => setMetric('e1rm')}>
            1RM
          </button>
          <button aria-pressed={metric === 'volume'} onClick={() => setMetric('volume')}>
            Volume
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <p className="empty">Không có bài nào khớp.</p>
      ) : (
        <div className="list">
          {list.map((ex) => {
            const last = lastSetsFor(data, ex.id, today)
            const top = last?.sets[0]
            const change = changes.get(ex.id)
            return (
              <div key={ex.id} className="list-item ex-row">
                <button
                  className="ex-open"
                  aria-pressed={picked ? picked.has(ex.id) : undefined}
                  onClick={() => (picked ? toggle(ex.id) : onOpen(ex))}
                >
                  {picked && (
                    <span className="ex-tick">
                      <IconCheck className="ico" />
                    </span>
                  )}
                  <span className="grow">
                    <span className="truncate lift-name" style={{ display: 'block' }}>
                      {ex.name}
                    </span>
                    <span className="dim num truncate" style={{ display: 'block' }}>
                      <span className="ex-group">{LIFT_GROUP_LABELS[ex.group]}</span> ·{' '}
                      {GEAR_LABELS[ex.gear]}
                      {top
                        ? ` · lần cuối ${setLabel(asLogged(ex, last), top)} (${shortDate(last!.date)})`
                        : ' · chưa tập lần nào'}
                    </span>
                  </span>
                </button>
                {!picked && (top || change) && (
                  <button
                    className="ex-delta"
                    onClick={() => onProgress(ex)}
                    aria-label={`Xem tiến bộ ${ex.name}`}
                  >
                    {change ? (
                      <Delta pct={metric === 'e1rm' ? change.e1rm : change.volume} />
                    ) : (
                      <span className="dim">mới</span>
                    )}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {picked && (
        <div className="ex-pickbar">
          <button
            className="btn danger full"
            disabled={toDelete.length === 0}
            onClick={() => setConfirming(true)}
          >
            {toDelete.length === 0 ? 'Chưa chọn bài nào' : `Xoá ${toDelete.length} bài khỏi app`}
          </button>
        </div>
      )}

      {!picked && deleted.length > 0 && (
        <details className="card ex-deleted">
          <summary>Bài đã xoá ({deleted.length})</summary>
          <div className="list">
            {deleted.map((ex) => (
              <div key={ex.id} className="list-item compact">
                <span className="grow truncate">{ex.name}</span>
                <button
                  className="btn sm"
                  aria-label={`Khôi phục ${ex.name}`}
                  onClick={() => restoreExercise(ex.id)}
                >
                  Khôi phục
                </button>
              </div>
            ))}
          </div>
        </details>
      )}

      {confirming && (
        <DeleteExercises
          exercises={toDelete}
          onClose={() => setConfirming(false)}
          onDeleted={() => {
            setConfirming(false)
            setPicked(null)
          }}
        />
      )}
    </>
  )
}
