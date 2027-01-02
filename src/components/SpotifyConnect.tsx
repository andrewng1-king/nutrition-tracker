import { useState } from 'react'
import { useSpotify } from '../lib/hooks'
import { connectedClientId, isClientId, loginUrl, redirectUri } from '../lib/spotify'
import { setSettings } from '../lib/storage'

/** Kết nối tài khoản Spotify lần đầu, hiện ở tab Spotify khi chưa kết nối. */
export function SpotifyConnect({ clientId }: { clientId?: string }) {
  const spotify = useSpotify()
  const [id, setId] = useState(clientId ?? '')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bad = id !== '' && !isClientId(id)
  const message = error ?? spotify.notice

  return (
    <>
      <p className="sb-ex">Kết nối để bấm là phát (cần Premium)</p>
      <ol className="set-steps">
        <li>
          Mở{' '}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
            Spotify Dashboard
          </a>
          , đăng nhập bằng tài khoản Premium rồi bấm Create app.
        </li>
        <li>
          Tên và mô tả điền gì cũng được. Chọn Web API. Ở ô Redirect URI dán đúng địa chỉ này:
          <code>{redirectUri()}</code>
          <button
            className="sb-btn small"
            onClick={() => {
              navigator.clipboard?.writeText(redirectUri()).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }}
          >
            {copied ? 'Đã chép' : 'Chép địa chỉ'}
          </button>
        </li>
        <li>Lưu lại, chép Client ID của app đó và dán vào đây. Không cần Client secret.</li>
      </ol>
      <div className="field">
        <label htmlFor="s-spotify">Client ID</label>
        <input
          id="s-spotify"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={id}
          aria-invalid={bad || undefined}
          onChange={(e) => {
            const next = e.target.value.trim()
            setId(next)
            if (isClientId(next)) setSettings({ spotifyClientId: next })
            else if (!next) setSettings({ spotifyClientId: undefined })
          }}
        />
      </div>
      {bad && <p className="ws-hint warn">Client ID có đúng 32 ký tự, gồm số và chữ a–f.</p>}
      <button
        className="sb-btn main"
        data-tone="music"
        disabled={!isClientId(id) || spotify.busy}
        onClick={() => {
          setError(null)
          loginUrl(id).then(
            (url) => location.assign(url),
            () => setError('Trình duyệt này không kết nối được. Mở app bằng địa chỉ https.'),
          )
        }}
      >
        {spotify.busy ? 'Đang kết nối…' : 'Kết nối Spotify'}
      </button>
      {message && (
        <p className="ws-hint warn" role="alert">
          {message}
        </p>
      )}
    </>
  )
}

/** Kết nối từ bản trước chỉ được ra lệnh phát, chưa được xem danh sách playlist. */
export function SpotifyReconnect() {
  const { notice, busy } = useSpotify()
  return (
    <>
      <p className="sb-ex">Cần thêm một quyền</p>
      <p className="ws-hint">
        Để hiện playlist của bạn ở đây, Spotify cần bạn đồng ý cho app xem danh sách đó. Chỉ làm
        một lần.
      </p>
      <button
        className="sb-btn main"
        data-tone="music"
        disabled={busy}
        onClick={() => {
          const id = connectedClientId()
          if (id) void loginUrl(id).then((url) => location.assign(url))
        }}
      >
        {busy ? 'Đang kết nối…' : 'Cho xem playlist'}
      </button>
      {notice && (
        <p className="ws-hint warn" role="alert">
          {notice}
        </p>
      )}
    </>
  )
}
