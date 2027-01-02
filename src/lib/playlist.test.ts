import { describe, expect, it } from 'vitest'
import { playlistLinks } from './playlist'
import { emptyData, readAppData } from './readData'

const ID = '37i9dQZF1DX76Wlfdnj7AP'
const links = { app: `spotify:playlist:${ID}`, web: `https://open.spotify.com/playlist/${ID}` }

describe('link playlist Spotify', () => {
  it('đọc mọi kiểu link Spotify cho chép', () => {
    for (const raw of [
      `https://open.spotify.com/playlist/${ID}`,
      `  https://open.spotify.com/playlist/${ID}?si=abc123&pi=x \n`,
      `https://open.spotify.com/intl-vi/playlist/${ID}`,
      `https://open.spotify.com/user/someone/playlist/${ID}`,
      `spotify:playlist:${ID}`,
    ]) {
      expect(playlistLinks(raw)).toEqual(links)
    }
  })

  it('link rút gọn thì giữ nguyên link', () => {
    const short = 'https://spotify.link/AbC123xyz'
    expect(playlistLinks(short)).toEqual({ app: short, web: short })
  })

  it('không phải playlist Spotify thì bỏ', () => {
    for (const raw of [
      undefined,
      42,
      '',
      'nhạc tập',
      `https://open.spotify.com/track/${ID}`,
      `https://open.spotify.com/playlist/${ID}xx`,
      `https://open.spotify.com.evil.com/playlist/${ID}`,
      `javascript:alert(1)//open.spotify.com/playlist/${ID}`,
    ]) {
      expect(playlistLinks(raw)).toBeNull()
    }
  })

  it('link đã lưu còn nguyên sau khi đọc lại từ backup hoặc Supabase', () => {
    const data = emptyData()
    data.settings.playlist = links.web
    expect(readAppData(JSON.parse(JSON.stringify(data))).settings.playlist).toBe(links.web)
  })
})
