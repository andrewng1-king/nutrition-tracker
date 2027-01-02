import { describe, expect, it } from 'vitest'
import { arrange, playlistId } from './playlist'
import { emptyData, readAppData } from './readData'

const ID = '37i9dQZF1DX76Wlfdnj7AP'

describe('link playlist Spotify', () => {
  it('đọc mọi kiểu link Spotify cho chép', () => {
    for (const raw of [
      `https://open.spotify.com/playlist/${ID}`,
      `  https://open.spotify.com/playlist/${ID}?si=abc123&pi=x \n`,
      `https://open.spotify.com/intl-vi/playlist/${ID}`,
      `https://open.spotify.com/user/someone/playlist/${ID}`,
      `spotify:playlist:${ID}`,
    ]) {
      expect(playlistId(raw)).toBe(ID)
    }
  })

  it('không phải playlist Spotify thì bỏ', () => {
    for (const raw of [
      undefined,
      42,
      '',
      'https://spotify.link/AbC123xyz',
      `https://open.spotify.com/track/${ID}`,
      `https://open.spotify.com/playlist/${ID}xx`,
      `https://open.spotify.com.evil.com/playlist/${ID}`,
      `javascript:alert(1)//open.spotify.com/playlist/${ID}`,
    ]) {
      expect(playlistId(raw)).toBeNull()
    }
  })

  it('lựa chọn còn nguyên sau khi đọc lại từ backup hoặc Supabase', () => {
    const data = emptyData()
    data.settings.songPlaylist = ID
    expect(readAppData(JSON.parse(JSON.stringify(data))).settings.songPlaylist).toBe(ID)
  })
})

describe('xếp ô', () => {
  const lists = ['a', 'b', 'c'].map((id) => ({ id, name: id }))
  const ids = (song?: string, workout: string | null = null) => {
    const r = arrange(lists, song, workout)
    return [r.song?.id, r.rest.map((l) => l.id).join('')]
  }
  it('bài tủ ra ô lớn, playlist tập lên đầu, không ô nào lặp hay mất', () => {
    expect(ids()).toEqual([undefined, 'abc'])
    expect(ids('b', 'c')).toEqual(['b', 'ca'])
    expect(ids('c', 'c')).toEqual(['c', 'ab'])
    expect(ids('đã xoá', null)).toEqual([undefined, 'abc'])
  })
})
