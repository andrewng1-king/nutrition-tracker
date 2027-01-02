import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { playlistLinks } from '../lib/playlist'
import {
  SpotifyError,
  nextTrack,
  nowPlaying,
  pauseMusic,
  playPlaylist,
  resumeMusic,
  spotifyStore,
  type NowPlaying,
  type SpotifyProblem,
} from '../lib/spotify'
import { IconSpotify } from './icons'
import { Popup } from './Popup'

type Open = { kind: 'controls'; now: NowPlaying } | { kind: 'problem'; error: SpotifyError }

const asError = (e: unknown) => (e instanceof SpotifyError ? e : new SpotifyError('refused', String(e)))

/**
 * Nhạc tập, ở góc phải trang buổi tập. Chưa kết nối Spotify thì là đường link mở playlist.
 * Đã kết nối thì bấm là phát; đang phát rồi thì bấm mở bảng tạm dừng / qua bài.
 *
 * Điện thoại mở thẳng app Spotify: link web bấm từ app đã cài lên màn hình chính có thể mở
 * ra trình duyệt. Máy tính mở tab web, vì có thể chưa cài Spotify.
 */
export function PlaylistButton({ playlist }: { playlist?: string }) {
  const { connected } = useSyncExternalStore(spotifyStore.subscribe, spotifyStore.get)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  const links = playlistLinks(playlist)
  const phone = window.matchMedia('(pointer: coarse)').matches
  const uri = links?.app.startsWith('spotify:') ? links.app : null
  const waiting = open?.kind === 'problem' && open.error.problem === 'asleep'

  // Spotify ngủ thì người dùng được đưa sang đó đánh thức; quay lại đây là phát luôn.
  const retry = useRef(() => {})
  retry.current = () => {
    if (!uri || busy) return
    setBusy(true)
    playPlaylist(uri, phone, { keepOther: true })
      .then(() => setOpen(null))
      .catch((e: unknown) => setOpen({ kind: 'problem', error: asError(e) }))
      .finally(() => setBusy(false))
  }
  useEffect(() => {
    if (!waiting) return
    const back = () => {
      if (document.visibilityState === 'visible') retry.current()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [waiting])

  if (!links) return null
  const inApp = phone && uri !== null
  const link = {
    href: inApp ? links.app : links.web,
    target: inApp ? undefined : '_blank',
    rel: 'noreferrer',
  }

  if (!connected && !open) {
    return (
      <a className="sb-btn small music-btn" {...link} aria-label="Mở playlist tập trong Spotify">
        <IconSpotify />
      </a>
    )
  }

  const play = async () => {
    if (!uri) {
      // link rút gọn không có mã playlist để ra lệnh phát
      window.open(links.web, '_blank', 'noreferrer')
      return
    }
    setBusy(true)
    try {
      if ((await playPlaylist(uri, phone)) === 'already') {
        const now = await nowPlaying()
        if (now) setOpen({ kind: 'controls', now })
      }
    } catch (e) {
      const error = asError(e)
      setOpen({ kind: 'problem', error })
      // Hộp thoại vẫn có link, phòng khi trình duyệt chặn việc tự mở app khác.
      if (inApp && (error.problem === 'asleep' || error.problem === 'offline')) {
        location.href = links.app
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className="sb-btn small music-btn"
        aria-label="Phát playlist tập"
        aria-busy={busy}
        disabled={busy}
        onClick={() => void play()}
      >
        <IconSpotify />
      </button>
      {open?.kind === 'controls' && (
        <Controls
          first={open.now}
          link={link}
          onClose={() => setOpen(null)}
          onError={(e) => setOpen({ kind: 'problem', error: asError(e) })}
        />
      )}
      {open?.kind === 'problem' && (
        <Popup label="Chưa phát được nhạc" onClose={() => setOpen(null)}>
          <p className="pop-title">{PROBLEMS[open.error.problem][0]}</p>
          <p className="pop-text">
            {PROBLEMS[open.error.problem][1]}
            {open.error.problem === 'refused' && ` (${open.error.message})`}
          </p>
          <a className="btn primary full" {...link}>
            Mở Spotify
          </a>
          <button className="btn full" onClick={() => setOpen(null)}>
            Đóng
          </button>
        </Popup>
      )}
    </>
  )
}

const PROBLEMS: Record<SpotifyProblem, [title: string, text: string]> = {
  asleep: ['Spotify đang ngủ', 'Mở Spotify rồi quay lại đây, nhạc sẽ tự phát.'],
  offline: ['Không gọi được Spotify', 'Mạng yếu hoặc đang mất. Bấm phát trong app Spotify nhé.'],
  login: ['Cần kết nối lại Spotify', 'Lượt đăng nhập đã hết hạn. Vào Cài đặt, mục Nhạc tập để kết nối lại.'],
  premium: ['Cần Spotify Premium', 'Spotify chỉ cho tài khoản Premium phát nhạc từ app khác.'],
  refused: ['Spotify từ chối lệnh này', 'Thử lại, hoặc bấm phát trong app Spotify.'],
}

function Controls({
  first,
  link,
  onClose,
  onError,
}: {
  first: NowPlaying
  link: { href: string; target?: string; rel: string }
  onClose: () => void
  onError: (e: unknown) => void
}) {
  const [now, setNow] = useState(first)
  const [busy, setBusy] = useState(false)

  const run = async (command: () => Promise<unknown>, playing: boolean) => {
    setBusy(true)
    try {
      await command()
      // Spotify cần một nhịp mới báo đúng bài mới
      await new Promise((done) => setTimeout(done, 500))
      const after = await nowPlaying().catch(() => null)
      setNow((old) => ({ ...(after ?? old), playing }))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popup label="Nhạc tập" onClose={onClose}>
      <p className="pop-title">{now.track || 'Đang phát nhạc'}</p>
      {now.artist && <p className="pop-text">{now.artist}</p>}
      <div className="grid2">
        <button
          className="btn primary full"
          disabled={busy}
          onClick={() => void run(now.playing ? pauseMusic : resumeMusic, !now.playing)}
        >
          {now.playing ? 'Tạm dừng' : 'Phát tiếp'}
        </button>
        <button className="btn full" disabled={busy} onClick={() => void run(nextTrack, true)}>
          Bài kế
        </button>
      </div>
      <a className="btn full" {...link}>
        Mở Spotify
      </a>
    </Popup>
  )
}
