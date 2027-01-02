import { describe, expect, it } from 'vitest'
import { arrange, byName, moveItem, playlistId } from './playlist'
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
    data.settings.playlistOrder = [ID]
    const { songPlaylist, playlistOrder } = readAppData(JSON.parse(JSON.stringify(data))).settings
    expect([songPlaylist, playlistOrder]).toEqual([ID, [ID]])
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

  it('tự xếp thì theo đúng thứ tự đó, playlist mới nằm cuối', () => {
    const rest = (order: string[], song?: string) =>
      arrange(lists, song, 'b', order).rest.map((l) => l.id).join('')
    expect(rest(['c', 'a', 'b'])).toBe('cab')
    expect(rest(['c', 'đã xoá'])).toBe('cab')
    expect(rest(['c', 'a', 'b'], 'c')).toBe('ab')
  })

  it('đổi chỗ và xếp theo tên tiếng Việt', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    const names = ['Tập 10', 'Đi bộ', 'Tập 2', 'chạy'].map((name) => ({ id: name, name }))
    expect(byName(names).map((l) => l.name)).toEqual(['chạy', 'Đi bộ', 'Tập 2', 'Tập 10'])
  })
})
