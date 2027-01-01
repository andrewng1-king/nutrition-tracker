import { useMemo } from 'react'
import { useData } from '../lib/hooks'
import { planWithTargets } from '../lib/lift'
import {
  chooseRest,
  chooseRun,
  chooseWorkout,
  exerciseMap,
  getDay,
} from '../lib/storage'
import { isTrained, suggestWorkout, workoutOptions, type Workout } from '../lib/today'
import type { LiftMode } from '../lib/types'
import { IconMoon, IconPullUp, IconShoe } from './icons'
import { Sheet } from './Sheet'

/**
 * Đổi buổi cho một ngày: các buổi của người dùng xếp theo số ngày đã nghỉ, rồi tới
 * chạy, calisthenic, nghỉ. Chọn xong bảng đổi theo ngay, chưa mở buổi tập — trừ khi
 * tập tự do, lúc đó chẳng có gì để xem trước.
 */
export function SwitchSheet({
  date,
  title,
  currentKey,
  onClose,
  onFree,
}: {
  date: string
  title: string
  /** buổi đang hiện trên bảng */
  currentKey?: string
  onClose: () => void
  /** mở buổi tập trống để tự thêm bài */
  onFree: (mode: LiftMode) => void
}) {
  const data = useData()
  const exById = useMemo(() => exerciseMap(data), [data])
  const options = useMemo(() => workoutOptions(data, date, exById), [data, date, exById])
  const day = getDay(date, data)
  const ran = (day.run?.distanceKm ?? 0) > 0

  const pick = (w: Workout) => {
    chooseWorkout(date, w.mode, planWithTargets(data, w, date, exById))
    onClose()
  }
  const free = (mode: LiftMode) => {
    chooseWorkout(date, mode, [])
    onFree(mode)
  }

  return (
    <Sheet title={title} className="switch" onClose={onClose}>
      {options.list.length > 0 ? (
        <>
          <h2 className="switch-label">
            {options.from === 'template' ? 'Buổi mẫu của bạn' : 'Các buổi gần đây'}, nghỉ lâu
            nhất lên trước
          </h2>
          {options.list.map((w) => (
            <button
              key={w.key}
              className="switch-opt"
              aria-pressed={w.key === currentKey}
              onClick={() => pick(w)}
            >
              <span className="grow">
                <b>{w.name}</b>
                <span>
                  {w.mode === 'calisthenic' && 'Calisthenic, '}
                  {w.items.length} bài, {w.items.reduce((sum, i) => sum + i.sets, 0)} set
                </span>
              </span>
              <span className="switch-rest">
                <b>{w.rest ?? 'Mới'}</b>
                <span>{w.rest === null ? 'chưa tập' : 'ngày nghỉ'}</span>
              </span>
            </button>
          ))}
          <h2 className="switch-label">Hoặc</h2>
        </>
      ) : (
        <p className="switch-label">
          Chưa có buổi nào để chọn lại. Tập một buổi, rồi bấm “Lưu thành buổi mẫu” để lần sau
          thấy nó ở đây.
        </p>
      )}

      <div className="switch-tiles">
        <button
          data-tone="run"
          disabled={ran}
          onClick={() => {
            chooseRun(date)
            onClose()
          }}
        >
          <IconShoe className="ico" />
          {ran ? 'Đã chạy' : 'Chạy bộ'}
        </button>
        <button
          data-tone="calisthenic"
          onClick={() => {
            const w = suggestWorkout(options, 'calisthenic')
            if (w) pick(w)
            else free('calisthenic')
          }}
        >
          <IconPullUp className="ico" />
          Calisthenic
        </button>
        <button
          data-tone="rest"
          // Đã có gì trong log thì ngày đó không còn là ngày nghỉ nữa.
          disabled={isTrained(day)}
          onClick={() => {
            chooseRest(date)
            onClose()
          }}
        >
          <IconMoon className="ico" />
          Nghỉ
        </button>
      </div>

      <button className="switch-free" onClick={() => free('gym')}>
        Tập tự do, không theo mẫu
      </button>
    </Sheet>
  )
}
