// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportJSON } from './storage'

const URI = 'spotify:playlist:37i9dQZF1DX76Wlfdnj7AP'
const CLIENT = 'a'.repeat(32)
const TOKEN = 'nutrition-tracker-spotify'

const device = (type: string, is_active = false, id = type) => ({
  id,
  name: type,
  type,
  is_active,
  is_restricted: false,
})
const player = (is_playing: boolean, uri = URI, d = device('Smartphone', true)) => ({
  is_playing,
  context: { uri },
  device: d,
  item: { name: 'Bài A', artists: [{ name: 'X' }, { name: 'Y' }] },
})

type Reply = { status?: number; body?: unknown }
let calls: string[]
let routes: Record<string, Reply[]>

/** Mỗi đường dẫn có một hàng câu trả lời; câu cuối dùng lại mãi. */
function reply(key: string, ...replies: Reply[]) {
  routes[key] = replies
}

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  history.replaceState(null, '', '/')
  calls = []
  routes = {}
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url.replace('https://api.spotify.com/v1/me', '').replace('https://accounts.spotify.com', '')}`
    calls.push(key + (init.body ? ` ${init.body}` : ''))
    const queue = routes[key]
    if (!queue) throw new Error(`không ai trả lời ${key}`)
    const r = queue.length > 1 ? queue.shift()! : queue[0]
    const status = r.status ?? (r.body === undefined ? 204 : 200)
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status })
  })
})
afterEach(() => vi.unstubAllGlobals())

async function connected(expiresAt = Date.now() + 3600_000) {
  localStorage.setItem(
    TOKEN,
    JSON.stringify({ clientId: CLIENT, access: 'A1', refresh: 'R1', expiresAt }),
  )
  return import('./spotify')
}
const fast = { pollMs: 1 }

describe('phát playlist', () => {
  it('điện thoại đang thức: ra lệnh phát đúng playlist trên điện thoại', async () => {
    const s = await connected()
    reply('GET /player', {}, { body: player(true) })
    reply('GET /player/devices', { body: { devices: [device('Computer', true), device('Smartphone')] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(URI, true, fast)).toBe('started')
    expect(calls).toContain(`PUT /player/play?device_id=Smartphone {"context_uri":"${URI}"}`)
  })

  it('ở phòng gym mà chỉ có máy tính ở nhà đang mở thì không phát ở đó', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true, URI, device('Computer', true)) })
    reply('GET /player/devices', { body: { devices: [device('Computer', true)] } })
    await expect(s.playPlaylist(URI, true, fast)).rejects.toMatchObject({ problem: 'asleep' })
    expect(calls.some((c) => c.startsWith('PUT'))).toBe(false)
  })

  it('đang phát playlist này thì để yên, đang tạm dừng thì phát tiếp từ chỗ dừng', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true) })
    expect(await s.playPlaylist(URI, true, fast)).toBe('already')
    reply('GET /player', { body: player(false) }, { body: player(true) })
    reply('PUT /player/play', {})
    expect(await s.playPlaylist(URI, true, fast)).toBe('started')
    expect(calls.at(-2)).toBe('PUT /player/play')
  })

  it('nhạc khác đang phát: bấm nút thì đổi, quay lại từ Spotify thì để yên', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true, 'spotify:album:x') })
    reply('GET /player/devices', { body: { devices: [device('Smartphone', true)] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(URI, true, { ...fast, keepOther: true })).toBe('already')
    expect(calls).toHaveLength(1)
    expect(await s.playPlaylist(URI, true, fast)).toBe('started')
  })

  it('Spotify nhận lệnh mà không phát thật thì coi là đang ngủ', async () => {
    const s = await connected()
    reply('GET /player', {})
    reply('GET /player/devices', { body: { devices: [device('Smartphone')] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    await expect(s.playPlaylist(URI, true, fast)).rejects.toMatchObject({ problem: 'asleep' })
  })

  it('phân biệt thiếu Premium, mất mạng và bị từ chối', async () => {
    const s = await connected()
    reply('PUT /player/pause', { status: 403, body: { error: { reason: 'PREMIUM_REQUIRED' } } })
    await expect(s.pauseMusic()).rejects.toMatchObject({ problem: 'premium' })
    reply('PUT /player/pause', { status: 403, body: { error: { message: 'User not registered' } } })
    await expect(s.pauseMusic()).rejects.toMatchObject({
      problem: 'refused',
      message: 'User not registered',
    })
    await expect(s.nextTrack()).rejects.toMatchObject({ problem: 'offline' })
  })
})

describe('token', () => {
  it('hết hạn thì làm mới một lần dù nhiều lệnh cùng lúc, và nhớ refresh token mới', async () => {
    const s = await connected(0)
    reply('POST /api/token', { body: { access_token: 'A2', refresh_token: 'R2', expires_in: 3600 } })
    reply('PUT /player/pause', {})
    await Promise.all([s.pauseMusic(), s.pauseMusic()])
    expect(calls.filter((c) => c.startsWith('POST'))).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(TOKEN)!)).toMatchObject({ access: 'A2', refresh: 'R2' })
  })

  it('không có refresh token mới thì giữ cái cũ', async () => {
    const s = await connected(0)
    reply('POST /api/token', { body: { access_token: 'A2', expires_in: 3600 } })
    reply('PUT /player/pause', {})
    await s.pauseMusic()
    expect(JSON.parse(localStorage.getItem(TOKEN)!).refresh).toBe('R1')
  })

  it('quá 6 tháng: báo kết nối lại; Spotify trục trặc thì không đăng xuất', async () => {
    const s = await connected(0)
    reply('POST /api/token', { status: 503, body: {} })
    await expect(s.pauseMusic()).rejects.toMatchObject({ problem: 'offline' })
    expect(s.spotifyStore.get().connected).toBe(true)
    reply('POST /api/token', { status: 400, body: { error: 'invalid_grant' } })
    await expect(s.pauseMusic()).rejects.toMatchObject({ problem: 'login' })
    expect(s.spotifyStore.get().connected).toBe(false)
  })

  it('không lọt vào file backup', async () => {
    await connected()
    expect(exportJSON()).not.toContain('R1')
  })
})

describe('đăng nhập', () => {
  const settle = () => new Promise((done) => setTimeout(done, 5))

  it('đi và về: đổi mã lấy token, gỡ mã khỏi địa chỉ', async () => {
    const s = await import('./spotify')
    const url = new URL(await s.loginUrl(CLIENT))
    expect(url.searchParams.get('redirect_uri')).toBe(s.redirectUri())
    expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
    history.replaceState(null, '', `/?code=C1&state=${url.searchParams.get('state')}`)
    reply('POST /api/token', { body: { access_token: 'A1', refresh_token: 'R1', expires_in: 3600 } })
    expect(s.finishLogin()).toBe(true)
    expect(location.search).toBe('')
    await settle()
    expect(s.spotifyStore.get()).toMatchObject({ connected: true, busy: false, notice: null })
  })

  it('sai state, bị huỷ, hay ?code= của bên khác thì không đổi token', async () => {
    const s = await import('./spotify')
    await s.loginUrl(CLIENT)
    history.replaceState(null, '', '/?code=C1&state=spotify-gia')
    expect(s.finishLogin()).toBe(true)
    expect(s.spotifyStore.get().notice).toContain('hết hạn')
    const url = new URL(await s.loginUrl(CLIENT))
    history.replaceState(null, '', `/?error=access_denied&state=${url.searchParams.get('state')}`)
    s.finishLogin()
    expect(s.spotifyStore.get().notice).toContain('không được cho phép')
    history.replaceState(null, '', '/?code=C1&state=khac')
    expect(s.finishLogin()).toBe(false)
    expect(calls).toEqual([])
  })
})
