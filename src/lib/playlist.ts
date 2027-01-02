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

/** Tách ô lớn khỏi lưới, và đưa playlist tập (link dán từ bản trước) lên đầu. */
export function arrange(
  lists: Playlist[],
  songId: string | undefined,
  workoutId: string | null,
): { song: Playlist | undefined; rest: Playlist[] } {
  const rest = lists.filter((l) => l.id !== songId)
  return {
    song: lists.find((l) => l.id === songId),
    rest: [...rest.filter((l) => l.id === workoutId), ...rest.filter((l) => l.id !== workoutId)],
  }
}
