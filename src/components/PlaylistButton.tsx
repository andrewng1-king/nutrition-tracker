import { playlistLinks } from '../lib/playlist'

/**
 * Mở playlist tập trong Spotify. Điện thoại đi thẳng vào app: link web bấm từ app đã cài
 * lên màn hình chính có thể mở ra trình duyệt. Máy tính thì mở tab web, vì có thể chưa
 * cài Spotify. Chưa đặt playlist thì không hiện gì.
 */
export function PlaylistButton({ playlist }: { playlist?: string }) {
  const links = playlistLinks(playlist)
  if (!links) return null
  const phone = window.matchMedia('(pointer: coarse)').matches
  const inApp = phone && links.app.startsWith('spotify:')
  return (
    <a
      className="sb-btn small"
      href={inApp ? links.app : links.web}
      target={inApp ? undefined : '_blank'}
      rel="noreferrer"
      aria-label="Mở playlist tập trong Spotify"
    >
      Spotify
    </a>
  )
}
