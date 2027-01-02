/** Mã playlist trong link chia sẻ (kể cả /intl-vi/, ?si=…) hoặc trong spotify:playlist:… */
const PLAYLIST = /^(?:https?:\/\/open\.spotify\.com\/(?:[\w-]+\/)*playlist\/|spotify:playlist:)([A-Za-z0-9]{22})(?![A-Za-z0-9])/

/** Đọc mã playlist từ link; không phải link playlist Spotify thì null. */
export function playlistId(raw: unknown): string | null {
  return typeof raw === 'string' ? (PLAYLIST.exec(raw.trim())?.[1] ?? null) : null
}

export interface Playlist {
  id: string
  name: string
}

export const playlistUri = (id: string) => `spotify:playlist:${id}`
/** Mở trên web, cho máy tính có thể chưa cài Spotify. */
export const playlistWeb = (id: string) => `https://open.spotify.com/playlist/${id}`

/**
 * Tách ô lớn khỏi lưới rồi xếp lưới. Đã tự xếp thì theo `order`, playlist mới tạo sau đó nằm
 * cuối. Chưa xếp thì theo Spotify, playlist tập (link dán từ bản trước) lên đầu.
 */
export function arrange(
  lists: Playlist[],
  songId: string | undefined,
  workoutId: string | null,
  order: string[] = workoutId ? [workoutId] : [],
): { song: Playlist | undefined; rest: Playlist[] } {
  const place = new Map(order.map((id, i) => [id, i]))
  const at = (l: Playlist) => place.get(l.id) ?? order.length
  return {
    song: lists.find((l) => l.id === songId),
    rest: lists.filter((l) => l.id !== songId).sort((a, b) => at(a) - at(b)),
  }
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = items.slice()
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export const byName = (lists: Playlist[]) =>
  lists.slice().sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
