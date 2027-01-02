// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportJSON } from './storage'

const ID = '37i9dQZF1DX76Wlfdnj7AP'
const URI = `spotify:playlist:${ID}`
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
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
    expect(calls).toContain(`PUT /player/play?device_id=Smartphone {"context_uri":"${URI}"}`)
  })

  it('ở phòng gym mà chỉ có máy tính ở nhà đang mở thì không phát ở đó', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true, URI, device('Computer', true)) })
    reply('GET /player/devices', { body: { devices: [device('Computer', true)] } })
    await expect(s.playPlaylist(ID, true, fast)).rejects.toMatchObject({ problem: 'asleep' })
    expect(calls.some((c) => c.startsWith('PUT'))).toBe(false)
  })

  it('đang phát playlist này thì để yên, đang tạm dừng thì phát tiếp từ chỗ dừng', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true) })
    expect(await s.playPlaylist(ID, true, fast)).toBe('already')
    reply('GET /player', { body: player(false) }, { body: player(true) })
    reply('PUT /player/play', {})
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
    expect(calls.at(-2)).toBe('PUT /player/play')
  })

  it('nhạc khác đang phát: bấm nút thì đổi, quay lại từ Spotify thì để yên', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true, 'spotify:album:x') })
    reply('GET /player/devices', { body: { devices: [device('Smartphone', true)] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(ID, true, { ...fast, keepOther: true })).toBe('already')
    expect(calls).toHaveLength(1)
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
  })

  it('Spotify nhận lệnh mà không phát thật thì coi là đang ngủ', async () => {
    const s = await connected()
    reply('GET /player', {})
    reply('GET /player/devices', { body: { devices: [device('Smartphone')] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    await expect(s.playPlaylist(ID, true, fast)).rejects.toMatchObject({ problem: 'asleep' })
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
    await expect(s.resumeMusic(true, 1)).rejects.toMatchObject({ problem: 'offline' })
  })
})

describe('Spotify đang mở thì không báo ngủ', () => {
  const phoneOn = { body: { devices: [device('Smartphone', true)] } }

  it('vừa mở nên chưa có trong danh sách máy: đợi rồi phát', async () => {
    const s = await connected()
    reply('GET /player', {}, { body: player(true) })
    reply('GET /player/devices', { body: { devices: [] } }, { body: { devices: [] } }, phoneOn)
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
  })

  it('dừng đã lâu, "phát tiếp" bị 404: phát tiếp trên đúng máy này, không về đầu playlist', async () => {
    const s = await connected()
    reply('GET /player', { body: player(false) }, { body: player(true) })
    reply('PUT /player/play', { status: 404, body: { error: { reason: 'NO_ACTIVE_DEVICE' } } })
    reply('GET /player/devices', { body: { devices: [device('Computer', true), device('Smartphone')] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
    expect(calls).toContain('PUT /player/play?device_id=Smartphone')
  })

  it('lệnh phát bị 404 một lần thì thử lại', async () => {
    const s = await connected()
    reply('GET /player', {}, { body: player(true) })
    reply('GET /player/devices', phoneOn)
    reply('PUT /player/play?device_id=Smartphone', { status: 404, body: {} }, {})
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
  })

  it('báo "đang phát" chậm vài giây vẫn tính là đã phát', async () => {
    const s = await connected()
    const late = { body: player(false) }
    reply('GET /player', {}, late, late, late, late, late, late, late, { body: player(true) })
    reply('GET /player/devices', phoneOn)
    reply('PUT /player/play?device_id=Smartphone', {})
    expect(await s.playPlaylist(ID, true, fast)).toBe('started')
  })
})

describe('bài tủ và trạng thái đang phát', () => {
  it('ô một bài thì bật lặp lại; không bật được cũng không sao', async () => {
    const s = await connected()
    reply('GET /player', {}, { body: player(true) })
    reply('GET /player/devices', { body: { devices: [device('Smartphone')] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    reply('PUT /player/repeat?state=context', { status: 403, body: {} })
    expect(await s.playPlaylist(ID, true, { ...fast, repeat: true })).toBe('started')
    expect(calls.at(-1)).toBe('PUT /player/repeat?state=context')
  })

  it('đổi playlist: đợi Spotify báo đúng playlist mới rồi mới coi là xong', async () => {
    const s = await connected()
    const old = { body: player(true, 'spotify:playlist:cu') }
    reply('GET /player', old, old, old, { body: player(true) })
    reply('GET /player/devices', { body: { devices: [device('Smartphone', true)] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    await s.playPlaylist(ID, true, fast)
    expect(s.isContext(s.spotifyStore.get().now, ID)).toBe(true)
  })

  it('tạm dừng xong, câu trả lời cũ tới muộn không bật lại nút', async () => {
    const s = await connected()
    reply('GET /player', { body: player(true) })
    reply('PUT /player/pause', {})
    await s.nowPlaying()
    expect(s.spotifyStore.get()).toMatchObject({ heard: true, now: { playing: true } })
    const late = s.nowPlaying()
    await s.pauseMusic()
    await late
    expect(s.spotifyStore.get().now?.playing).toBe(false)
  })
})

describe('tiến độ và phát lại từ đầu', () => {
  const at = (is_playing: boolean, progress_ms: number) => ({
    body: {
      ...player(is_playing),
      progress_ms,
      item: { name: 'file.mp3', is_local: true, duration_ms: 200_000 },
    },
  })
  afterEach(() => vi.useRealTimers())

  it('tự đếm giữa hai lần hỏi, không vượt độ dài bài, tạm dừng thì đứng yên', async () => {
    const s = await connected()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    localStorage.setItem(
      TOKEN,
      JSON.stringify({ clientId: CLIENT, access: 'A1', refresh: 'R1', expiresAt: 3600_000 }),
    )
    reply('GET /player', at(true, 60_000))
    reply('PUT /player/pause', {})
    await s.nowPlaying()
    const pos = () => s.positionOf(s.spotifyStore.get().now!)
    vi.setSystemTime(5_000)
    expect(pos()).toBe(65_000)
    vi.setSystemTime(900_000)
    expect(pos()).toBe(200_000)
    vi.setSystemTime(10_000)
    await s.pauseMusic()
    vi.setSystemTime(50_000)
    expect(pos()).toBe(70_000)
  })

  it('đang phát thì tua về 0; đang tạm dừng thì tua rồi phát', async () => {
    const s = await connected()
    reply('GET /player', at(true, 60_000), at(false, 60_000))
    reply('PUT /player/seek?position_ms=0', {})
    reply('PUT /player/play', {})
    await s.nowPlaying()
    await s.restartSong(ID, true, 1)
    expect(calls.slice(1)).toEqual(['PUT /player/seek?position_ms=0'])
    expect(s.positionOf(s.spotifyStore.get().now!)).toBeLessThan(1000)
    await s.nowPlaying()
    await s.restartSong(ID, true, 1)
    expect(calls.at(-1)).toBe('PUT /player/play')
    expect(s.spotifyStore.get().now).toMatchObject({ playing: true, progressMs: 0 })
  })

  it('không tua được bài này thì phát lại playlist từ đầu', async () => {
    const s = await connected()
    reply('GET /player', at(true, 60_000))
    reply('PUT /player/seek?position_ms=0', { status: 403, body: { error: { message: 'x' } } })
    reply('GET /player/devices', { body: { devices: [device('Smartphone', true)] } })
    reply('PUT /player/play?device_id=Smartphone', {})
    await s.nowPlaying()
    await s.restartSong(ID, true, 1)
    expect(calls.at(-1)).toBe(
      `PUT /player/play?device_id=Smartphone {"context_uri":"${URI}","position_ms":0}`,
    )
  })
})

describe('danh sách playlist', () => {
  const page = (n: number, next: string | null) => ({
    body: { items: [{ id: `p${n}`, name: `P${n}` }, null, { id: `q${n}`, name: ' ' }], next },
  })

  it('lấy đủ các trang, thêm playlist tập chưa lưu, nhớ trên máy tới khi ngắt kết nối', async () => {
    const s = await connected()
    reply('GET /playlists?limit=50&offset=0', page(1, 'tiếp'))
    reply('GET /playlists?limit=50&offset=50', page(2, null))
    reply(`GET https://api.spotify.com/v1/playlists/${ID}?fields=name`, { body: { name: 'Gym' } })
    await s.loadPlaylists(ID)
    expect(s.spotifyStore.get().lists).toEqual([
      { id: ID, name: 'Gym' },
      { id: 'p1', name: 'P1' },
      { id: 'q1', name: 'Không tên' },
      { id: 'p2', name: 'P2' },
      { id: 'q2', name: 'Không tên' },
    ])
    vi.resetModules()
    const again = await import('./spotify')
    expect(again.spotifyStore.get().lists).toHaveLength(5)
    again.disconnectSpotify()
    expect(again.spotifyStore.get().lists).toBeNull()
    expect(localStorage.length).toBe(0)
  })

  it('token của bản trước thiếu quyền xem playlist, làm mới cũng không tự có', async () => {
    const s = await connected(0)
    expect(s.spotifyStore.get()).toMatchObject({ connected: true, canList: false })
    reply('POST /api/token', { body: { access_token: 'A2', expires_in: 3600 } })
    reply('PUT /player/pause', {})
    await s.pauseMusic()
    expect(s.spotifyStore.get().canList).toBe(false)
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
    expect(s.spotifyStore.get()).toMatchObject({
      connected: true,
      canList: true,
      busy: false,
      notice: null,
    })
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
