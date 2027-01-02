import { useLayoutEffect, type CSSProperties, type ReactNode } from 'react'
import { dateKey } from '../lib/dates'
import { shiftDate } from '../lib/format'
import { fullDate, type WeekDay } from '../lib/today'
import { IconChevron, IconSettings } from './icons'
import { Roll } from './Opening'

/** Loại ngày, mỗi loại một màu nền: nhìn màu là biết hôm nay tập gì. 'music' là tab Spotify. */
export type Tone = 'gym' | 'run' | 'calisthenic' | 'rest' | 'music'

/** Bề ngang từng ký tự của Barlow Condensed 700, tính theo cỡ chữ. */
const charWidth = (c: string) =>
  /[.,:]/.test(c) ? 0.25 : c === '1' ? 0.31 : c === '/' ? 0.36 : 0.47
export const textWidth = (s: string) => [...s].reduce((sum, c) => sum + charWidth(c), 0)
/** Đơn vị nhỏ hơn con số chừng này lần. */
const UNIT = 0.3

/** Tab đang chọn mang cùng màu với màn đang xem. */
export function useTone(tone: Tone) {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.tone = tone
    return () => {
      delete root.dataset.tone
    }
  }, [tone])
}

/**
 * Con số thật to. Số dài (12.400 kg) tự thu lại cho vừa bề ngang thay vì tràn khỏi màn.
 * Mở màn thì số quay, trừ khi nó đếm set.
 */
export function ScoreNumber({ value, unit }: { value: string; unit: string }) {
  const em = textWidth(value) + textWidth(unit) * UNIT + 0.1
  return (
    <p
      className="sb-score"
      data-comma={value.includes(',') || undefined}
      style={{ '--em': em } as CSSProperties}
    >
      <Roll still={unit === 'set'}>{value}</Roll>
      <span className="sb-unit">{unit}</span>
    </p>
  )
}

/**
 * Bảng điểm của ngày: nền một màu, một con số thật to để vượt qua, và bảy ngày trong
 * tuần. Chạm vào một ngày đã qua để xem lại ngày đó.
 */
export function Scoreboard({
  tone,
  date,
  setDate,
  onSettings,
  title,
  value,
  unit,
  note,
  week,
}: {
  tone: Tone
  date: string
  setDate: (d: string) => void
  onSettings: () => void
  title: string
  value: string
  unit: string
  note: string
  week: WeekDay[]
}) {
  const today = dateKey()

  return (
    <section className="sb" data-tone={tone}>
      <header className="sb-head">
        <span className="sb-date">{fullDate(date)}</span>
        <span className="sb-nav">
          <button onClick={() => setDate(shiftDate(date, -1))} aria-label="Ngày trước">
            <IconChevron className="ico left" />
          </button>
          {date < today && (
            <button onClick={() => setDate(shiftDate(date, 1))} aria-label="Ngày sau">
              <IconChevron className="ico right" />
            </button>
          )}
          <button onClick={onSettings} aria-label="Cài đặt">
            <IconSettings className="ico" />
          </button>
        </span>
      </header>

      <h1 className="sb-title">{title}</h1>
      <ScoreNumber value={value} unit={unit} />
      <p className="sb-note">{note}</p>

      <div className="sb-week" role="group" aria-label="Các ngày trong tuần">
        {week.map((d) => (
          <button
            key={d.date}
            data-done={d.done || undefined}
            aria-current={d.date === date ? 'date' : undefined}
            aria-label={`${fullDate(d.date)}${d.done ? ', đã tập' : ''}`}
            disabled={d.date > today}
            onClick={() => setDate(d.date)}
          >
            {d.label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Hàng ô chọn khoảng thời gian ở đáy bảng điểm. */
export function BoardPick<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: [T, string][]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="sb-week tb-periods" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  )
}

/** Hàng nút dính ngay trên thanh tab. */
export function ScoreFoot({ children }: { children: ReactNode }) {
  return <div className="sb-foot">{children}</div>
}
