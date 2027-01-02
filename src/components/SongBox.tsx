import { useEffect, useRef, useState } from 'react'
import { formatDuration } from '../lib/run'
import { nowPlaying, positionOf, type NowPlaying } from '../lib/spotify'
import { IconPause, IconPlay, IconRestart } from './icons'
import { Roll, useOpening } from './Opening'

/** độ mỗi mili giây: một vòng 3,6 giây */
const SPIN = 360 / 3600

/**
 * Xoay đĩa từng khung hình, kể cả khi máy bật Giảm chuyển động: người dùng muốn đĩa quay
 * lúc có nhạc. Dừng rồi phát tiếp là quay tiếp từ đúng góc đó.
 */
function useSpin(on: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const angle = useRef(0)
  useEffect(() => {
    if (!on) return
    let last = performance.now()
    let id = requestAnimationFrame(function turn(t) {
      angle.current = (angle.current + Math.max(0, t - last) * SPIN) % 360
      last = t
      if (ref.current) ref.current.style.transform = `rotate(${angle.current}deg)`
      id = requestAnimationFrame(turn)
    })
    return () => cancelAnimationFrame(id)
  }, [on])
  return ref
}

/**
 * Ô bài tủ: đĩa than in hình kính vỡ quay khi nhạc chạy, cần kim hạ xuống đĩa. Chạm đâu
 * trong ô cũng là phát / dừng, trừ nút phát lại từ đầu.
 */
export function SongBox({
  name,
  on,
  busy,
  now,
  onToggle,
  onRestart,
}: {
  name: string
  on: boolean
  busy: boolean
  /** chỉ đưa vào khi bài tủ đang phát hoặc đang tạm dừng trên máy này */
  now: NowPlaying | null
  onToggle: () => void
  onRestart: () => void
}) {
  const disc = useSpin(on)
  return (
    <section className="song" data-on={on || undefined} aria-label="Bài tủ">
      <div className="song-vinyl" aria-hidden="true">
        <div className="song-disc" ref={disc} />
        <div className="song-sheen" />
      </div>
      <svg className="song-arm" viewBox="0 0 60 120" fill="none" aria-hidden="true">
        <circle cx="44" cy="14" r="12" fill="#262b25" stroke="#a3ad9f" strokeWidth="2" />
        <circle cx="44" cy="14" r="4" fill="#e6ebe2" />
        <path
          d="M44 14L40 74L24 96"
          stroke="#e6ebe2"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M26 92L17 105" stroke="#1ed760" strokeWidth="9" strokeLinecap="round" />
      </svg>
      <h2 className="song-name">{name}</h2>
      <Progress now={now} />
      <div className="song-actions">
        <button className="song-restart" onClick={onRestart} aria-label={`Phát lại ${name} từ đầu`}>
          <IconRestart className="ico" />
        </button>
        <button
          className="song-play"
          onClick={onToggle}
          aria-label={`${on ? 'Tạm dừng' : 'Phát'} ${name}`}
          aria-busy={busy || undefined}
        >
          {on ? <IconPause className="music-ico" /> : <IconPlay className="music-ico" />}
        </button>
      </div>
    </section>
  )
}

const clock = (ms: number) => formatDuration(Math.floor(ms / 1000))

/** Spotify chỉ được hỏi 10 giây một lần, ở giữa thì tự đếm. */
function Progress({ now }: { now: NowPlaying | null }) {
  const [, tick] = useState(0)
  const playing = now?.playing ?? false
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => tick((n) => n + 1), 500)
    return () => clearInterval(id)
  }, [playing])

  const total = now?.durationMs ?? 0
  const at = now ? positionOf(now) : 0
  // Hết bài là lặp lại hoặc sang bài khác: hỏi ngay thay vì đứng yên ở cuối.
  const ended = playing && total > 0 && at >= total
  useEffect(() => {
    if (ended) nowPlaying().catch(() => {})
  }, [ended])

  // Spotify trả lời trễ hơn lúc mở tab: có bài rồi số và thanh mới chạy lên.
  const known = total > 0
  const bar = useOpening<HTMLDivElement>('scale', 'i', { replay: known })

  const pct = total ? Math.round((at / total) * 100) : 0
  return (
    <div
      className="song-progress"
      ref={bar}
      role="progressbar"
      aria-label="Tiến độ bài hát"
      aria-valuenow={pct}
      aria-valuetext={total ? `${clock(at)} trên ${clock(total)}` : clock(at)}
    >
      <p key={String(known)}>
        <span>
          <Roll>{clock(at)}</Roll>
        </span>
        {known && (
          <span>
            <Roll>{clock(total)}</Roll>
          </span>
        )}
      </p>
      <div>
        <i style={{ transform: `scaleX(${total ? at / total : 0})` }} />
      </div>
    </div>
  )
}
