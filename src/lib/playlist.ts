/** Mã playlist trong link chia sẻ (kể cả /intl-vi/, ?si=…) hoặc trong spotify:playlist:… */
const PLAYLIST = /^(?:https?:\/\/open\.spotify\.com\/(?:[\w-]+\/)*playlist\/|spotify:playlist:)([A-Za-z0-9]{22})(?![A-Za-z0-9])/
/** Link rút gọn: không có mã playlist bên trong, chỉ mở nguyên link được. */
const SHORT = /^https:\/\/spotify\.link\/[A-Za-z0-9]+/

export type PlaylistLinks = {
  /** mở thẳng app Spotify */
  app: string
  /** mở trên web, cho máy tính có thể chưa cài Spotify */
  web: string
}

/**
 * Đọc link playlist người dùng dán vào; không phải playlist Spotify thì null. Link trả về
 * luôn được dựng lại từ phần đã khớp, nên chữ lạ trong cài đặt không bao giờ thành href.
 */
export function playlistLinks(raw: unknown): PlaylistLinks | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  const id = PLAYLIST.exec(text)?.[1]
  if (id) {
    return { app: `spotify:playlist:${id}`, web: `https://open.spotify.com/playlist/${id}` }
  }
  const short = SHORT.exec(text)?.[0]
  return short ? { app: short, web: short } : null
}
