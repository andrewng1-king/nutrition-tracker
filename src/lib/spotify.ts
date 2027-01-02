/**
 * Điều khiển nhạc qua Spotify Web API, đăng nhập kiểu PKCE: không cần server, không có
 * client secret. Spotify vẫn là bên phát nhạc, app chỉ ra lệnh — nên Spotify phải đang mở
 * (kể cả chạy nền) trên máy, và tài khoản phải là Premium.
 *
 * Token nằm ở khoá localStorage riêng, KHÔNG thuộc AppData: không được lọt vào file backup
 * hay Supabase. Client ID thì công khai nên nằm trong cài đặt như bình thường.
 */
const TOKEN_KEY = 'nutrition-tracker-spotify'
const LOGIN_KEY = 'nutrition-tracker-spotify-login'
const ACCOUNTS = 'https://accounts.spotify.com'
const API = 'https://api.spotify.com/v1/me/player'
const SCOPES = 'user-read-playback-state user-modify-playback-state'
/** Tiền tố của `state`, để không nhận nhầm ?code= của bên khác. */
const STATE = 'spotify-'
const TIMEOUT_MS = 8000

/** login = phải kết nối lại · asleep = Spotify chưa mở trên máy này */
export type SpotifyProblem = 'login' | 'asleep' | 'premium' | 'offline' | 'refused'

export class SpotifyError extends Error {
  constructor(
    readonly problem: SpotifyProblem,
    message: string = problem,
  ) {
    super(message)
  }
}

interface Token {
  clientId: string
  access: string
  refresh: string
  expiresAt: number
}

export interface Device {
  id: string | null
  name: string
  type: string
  is_active: boolean
  is_restricted: boolean
}

export interface NowPlaying {
  playing: boolean
  track: string
  artist: string
  /** uri của playlist / album đang phát */
  context: string
  device: Device | null
}

// ---------------- token trên máy ----------------

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // không ghi được thì lần mở sau phải kết nối lại
  }
}

export const isClientId = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{32}$/i.test(v)

/** Trạng thái cho giao diện; `notice` là kết quả của lần đăng nhập vừa xong. */
export interface SpotifyState {
  connected: boolean
  busy: boolean
  notice: string | null
}

let state: SpotifyState = { connected: readToken() !== null, busy: false, notice: null }
const listeners = new Set<() => void>()

function setState(patch: Partial<SpotifyState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const spotifyStore = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

function readToken(): Token | null {
  const t = readJson<Token>(TOKEN_KEY)
  return t && typeof t.refresh === 'string' && isClientId(t.clientId) ? t : null
}

function saveToken(token: Token | null) {
  writeJson(TOKEN_KEY, token)
  setState({ connected: token !== null })
}

export function disconnectSpotify() {
  saveToken(null)
  setState({ notice: null })
}

// ---------------- đăng nhập ----------------

/** Phải khớp từng chữ với Redirect URI khai trong Spotify Dashboard. */
export const redirectUri = () => new URL('./', location.origin + location.pathname).href

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const random = (size: number) => base64url(crypto.getRandomValues(new Uint8Array(size)))

/** Link sang trang đồng ý của Spotify. Mã bí mật của lượt này được giữ lại trên máy. */
export async function loginUrl(clientId: string): Promise<string> {
  const verifier = random(48)
  const login = { clientId, verifier, state: STATE + random(16) }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  // localStorage chứ không phải sessionStorage: iPhone có thể dựng lại app lúc quay về.
  writeJson(LOGIN_KEY, login)
  return `${ACCOUNTS}/authorize?${new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    state: login.state,
    code_challenge_method: 'S256',
    code_challenge: base64url(new Uint8Array(hash)),
  })}`
}

/**
 * Gọi một lần lúc mở app. Trả về true nếu vừa từ trang đồng ý của Spotify quay lại; mã
 * đăng nhập được gỡ khỏi thanh địa chỉ ngay, phần đổi lấy token chạy tiếp ở nền.
 */
export function finishLogin(): boolean {
  const params = new URLSearchParams(location.search)
  const returned = params.get('state')
  if (!returned?.startsWith(STATE)) return false
  history.replaceState(null, '', redirectUri())

  const login = readJson<{ clientId: string; verifier: string; state: string }>(LOGIN_KEY)
  writeJson(LOGIN_KEY, null)
  const code = params.get('code')
  if (!login || login.state !== returned) {
    setState({ notice: 'Lượt kết nối này đã hết hạn. Mở app từ màn hình chính rồi kết nối lại.' })
  } else if (!code) {
    setState({ notice: 'Chưa kết nối: Spotify không được cho phép.' })
  } else {
    setState({ busy: true, notice: null })
    requestToken(login.clientId, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      code_verifier: login.verifier,
    })
      .then(saveToken)
      .catch((e: unknown) =>
        setState({
          notice:
            e instanceof SpotifyError && e.problem === 'offline'
              ? 'Mất mạng giữa chừng. Kết nối lại khi có mạng.'
              : 'Spotify không nhận lượt kết nối này. Kiểm tra Client ID và Redirect URI rồi thử lại.',
        }),
      )
      .finally(() => setState({ busy: false }))
  }
  return true
}

async function send(url: string, init: RequestInit): Promise<Response> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: abort.signal })
  } catch {
    throw new SpotifyError('offline')
  } finally {
    clearTimeout(timer)
  }
}

async function requestToken(
  clientId: string,
  params: Record<string, string>,
  oldRefresh = '',
): Promise<Token> {
  const res = await send(`${ACCOUNTS}/api/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, ...params }),
  })
  // Chỉ 4xx mới là đăng nhập hỏng; Spotify đang trục trặc thì giữ token lại.
  if (res.status >= 500 || res.status === 429) throw new SpotifyError('offline')
  if (!res.ok) throw new SpotifyError('login')
  const t = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number }
  return {
    clientId,
    access: t.access_token,
    // Spotify không phải lần nào cũng đổi refresh token
    refresh: t.refresh_token ?? oldRefresh,
    expiresAt: Date.now() + t.expires_in * 1000,
  }
}

let refreshing: Promise<string> | null = null

/** Refresh token cũ hỏng ngay khi có cái mới, nên hai lệnh cùng lúc phải dùng chung một lượt. */
function refreshAccess(): Promise<string> {
  refreshing ??= (async () => {
    const old = readToken()
    if (!old) throw new SpotifyError('login')
    try {
      const next = await requestToken(
        old.clientId,
        { grant_type: 'refresh_token', refresh_token: old.refresh },
        old.refresh,
      )
      saveToken(next)
      return next.access
    } catch (e) {
      if (e instanceof SpotifyError && e.problem === 'login') {
        // tab khác vừa đổi token trước mình thì dùng luôn token đó
        const now = readToken()
        if (now && now.refresh !== old.refresh) return now.access
        saveToken(null)
      }
      throw e
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

// ---------------- lệnh phát nhạc ----------------

async function call(method: string, path = '', body?: unknown): Promise<unknown> {
  const request = (access: string) =>
    send(API + path, {
      method,
      headers: {
        Authorization: `Bearer ${access}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const token = readToken()
  if (!token) throw new SpotifyError('login')
  let res = await request(
    token.expiresAt - Date.now() > 60_000 ? token.access : await refreshAccess(),
  )
  if (res.status === 401) res = await request(await refreshAccess())
  // Lệnh điều khiển có lúc trả 200 kèm chữ không phải JSON
  const data = (await res.json().catch(() => null)) as {
    error?: { message?: string; reason?: string }
  } | null
  if (res.ok) return data
  if (res.status === 401) throw new SpotifyError('login')
  if (res.status === 404) throw new SpotifyError('asleep')
  if (data?.error?.reason === 'PREMIUM_REQUIRED') throw new SpotifyError('premium')
  throw new SpotifyError('refused', data?.error?.message ?? `lỗi ${res.status}`)
}

export async function nowPlaying(): Promise<NowPlaying | null> {
  const p = (await call('GET')) as {
    is_playing?: boolean
    item?: { name?: string; artists?: { name: string }[] } | null
    context?: { uri?: string } | null
    device?: Device | null
  } | null
  if (!p) return null
  return {
    playing: p.is_playing === true,
    track: p.item?.name ?? '',
    artist: (p.item?.artists ?? []).map((a) => a.name).join(', '),
    context: p.context?.uri ?? '',
    device: p.device ?? null,
  }
}

export const pauseMusic = () => call('PUT', '/pause')
export const resumeMusic = () => call('PUT', '/play')
export const nextTrack = () => call('POST', '/next')

/**
 * Máy sẽ phát nhạc. Trên điện thoại chỉ nhận điện thoại: đang ở phòng gym mà máy tính
 * hay loa ở nhà còn mở Spotify thì nhạc không được bật lên ở đó.
 */
export function pickDevice(devices: Device[], phone: boolean): Device | null {
  const usable = devices.filter(
    (d) => d.id && !d.is_restricted && (!phone || d.type.toLowerCase() === 'smartphone'),
  )
  return (
    usable.find((d) => d.is_active) ??
    usable.find((d) => d.type.toLowerCase() === 'computer') ??
    usable[0] ??
    null
  )
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * Phát playlist. 'already' = đúng playlist này đang phát rồi, không đụng vào. Đang tạm
 * dừng ở playlist này thì phát tiếp từ chỗ dừng chứ không quay về bài đầu.
 *
 * `keepOther`: có nhạc gì đang phát trên máy thì để yên — dùng lúc quay lại từ Spotify,
 * khi người dùng có thể đã tự chọn nhạc khác.
 */
export async function playPlaylist(
  uri: string,
  phone: boolean,
  { keepOther = false, pollMs = 600 } = {},
): Promise<'started' | 'already'> {
  const now = await nowPlaying()
  const here = Boolean(now?.device && pickDevice([now.device], phone))
  const same = here && now?.context.endsWith(uri.replace('spotify:', ':'))
  if (here && now?.playing && (same || keepOther)) return 'already'

  if (same) {
    await resumeMusic()
  } else {
    const { devices = [] } = ((await call('GET', '/devices')) ?? {}) as { devices?: Device[] }
    const device = pickDevice(devices, phone)
    if (!device) throw new SpotifyError('asleep')
    await call('PUT', `/play?device_id=${encodeURIComponent(device.id!)}`, { context_uri: uri })
  }

  // iPhone đã cho Spotify ngủ thì lệnh vẫn có thể báo "nhận" mà không có tiếng: hỏi lại cho chắc.
  for (let i = 0; i < 5; i++) {
    await sleep(pollMs)
    // mất mạng lúc hỏi lại thì coi như lệnh đã chạy
    const after = await nowPlaying().catch(() => 'unknown' as const)
    if (after === 'unknown' || after?.playing) return 'started'
  }
  throw new SpotifyError('asleep')
}
