import { useState } from 'react'
import { isPhone, useNowPlaying, useSpotify } from '../lib/hooks'
import { isContext, isHere, pauseMusic, resumeMusic } from '../lib/spotify'
import { IconPause, IconPlay, IconSpotify } from './icons'

/**
 * Trang buổi tập che thanh tab, nên nhạc đang phát cần một nút dừng ngay ở đây. Chỉ hiện khi
 * đã có nhạc phát từ lúc mở app; dừng rồi thì thanh vẫn còn để phát tiếp.
 */
export function useMusicBar(): boolean {
  const { heard } = useSpotify()
  const now = useNowPlaying()
  return heard && isHere(now, isPhone())
}

export function MusicBar() {
  const { now, lists } = useSpotify()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!now) return null
  const name = lists?.find((l) => isContext(now, l.id))?.name ?? (now.track || 'Spotify')

  const toggle = async () => {
    setBusy(true)
    try {
      await (now.playing ? pauseMusic() : resumeMusic(isPhone()))
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="music-bar">
      <IconSpotify />
      <span className="truncate grow" role={failed ? 'alert' : undefined}>
        {failed ? 'Chưa được, mở tab Spotify thử lại' : name}
      </span>
      <button
        data-on={now.playing || undefined}
        disabled={busy}
        aria-label={`${now.playing ? 'Tạm dừng' : 'Phát tiếp'} ${name}`}
        onClick={() => void toggle()}
      >
        {now.playing ? <IconPause className="ico" /> : <IconPlay className="ico" />}
      </button>
    </div>
  )
}
