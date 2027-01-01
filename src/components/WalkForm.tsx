import { useState } from 'react'
import { n } from '../lib/format'
import { useData } from '../lib/hooks'
import { parseKg } from '../lib/lift'
import { kgInput } from '../lib/setRows'
import { getDay, setWalk } from '../lib/storage'
import { DEFAULT_WALK, lastWalk, walkBurnKcal } from '../lib/walk'
import { Page } from './Page'
import { ScoreNumber } from './Scoreboard'
import { Stepper } from './Stepper'

/**
 * Nhập buổi đi bộ dốc: ba con số đọc trên màn hình máy chạy. Lần sau điền sẵn số
 * của lần trước — thường chỉ việc bấm Lưu.
 */
export function WalkForm({ date, onDone }: { date: string; onDone: () => void }) {
  const data = useData()
  const existing = getDay(date, data).walk
  const [start] = useState(() => existing ?? lastWalk(data, date) ?? DEFAULT_WALK)
  const [minutes, setMinutes] = useState(kgInput(start.minutes))
  const [incline, setIncline] = useState(kgInput(start.inclinePct))
  const [speed, setSpeed] = useState(kgInput(start.speedKmh))

  const m = parseKg(minutes)
  const i = parseKg(incline)
  const s = parseKg(speed)
  const kcal = walkBurnKcal(m, s, i, data.settings.weightKg)
  const valid = m > 0 && s > 0

  return (
    <Page
      title="Đi bộ dốc"
      onBack={onDone}
      tone="gym"
      board={
        <section className="sb" data-tone="gym">
          <ScoreNumber value={valid ? n(kcal) : '0'} unit="kcal" />
          <p className="sb-note">
            Đốt thêm, ước tính theo {n(data.settings.weightKg)} kg. Đã trừ phần cơ thể tự đốt lúc
            đứng yên.
          </p>
        </section>
      }
    >
      <div className="walk-fields">
        <div>
          <span>Thời gian</span>
          <Stepper value={minutes} step={5} integer unit="phút" label="số phút" onChange={setMinutes} />
        </div>
        <div>
          <span>Độ dốc</span>
          <Stepper value={incline} step={0.5} unit="%" label="độ dốc" onChange={setIncline} />
        </div>
        <div>
          <span>Tốc độ</span>
          <Stepper value={speed} step={0.5} unit="km/h" label="tốc độ" onChange={setSpeed} />
        </div>
      </div>

      <button
        className="sb-btn main"
        data-tone="gym"
        disabled={!valid}
        onClick={() => {
          setWalk(date, { minutes: m, speedKmh: s, inclinePct: Math.max(0, i), burnKcal: kcal })
          onDone()
        }}
      >
        {existing ? 'Lưu thay đổi' : 'Lưu đi bộ dốc'}
      </button>

      {existing && (
        <div className="ws-links">
          <button
            className="danger"
            onClick={() => {
              setWalk(date, undefined)
              onDone()
            }}
          >
            Xoá đi bộ dốc
          </button>
        </div>
      )}
    </Page>
  )
}
