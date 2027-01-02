import { useState, useSyncExternalStore } from 'react'
import { setSettings } from '../lib/storage'
import {
  disconnectSpotify,
  isClientId,
  loginUrl,
  redirectUri,
  spotifyStore,
} from '../lib/spotify'

/** Kết nối tài khoản Spotify để nút nhạc phát thẳng, nằm trong mục Nhạc tập ở Cài đặt. */
export function SpotifyConnect({ clientId }: { clientId?: string }) {
  const spotify = useSyncExternalStore(spotifyStore.subscribe, spotifyStore.get)
  const [id, setId] = useState(clientId ?? '')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bad = id !== '' && !isClientId(id)
  const message = error ?? spotify.notice

  if (spotify.connected) {
    return (
      <>
        <p className="sb-ex">Đã kết nối Spotify</p>
        <p className="ws-hint">
          Bấm biểu tượng Spotify ở trang buổi tập là phát playlist. Đang phát thì bấm lần nữa để
          tạm dừng hoặc qua bài. Spotify bắt kết nối lại sau mỗi 6 tháng.
        </p>
        <button className="sb-btn" onClick={disconnectSpotify}>
          Ngắt kết nối Spotify
        </button>
      </>
    )
  }

  return (
    <>
      <p className="sb-ex">Bấm là phát luôn (cần Premium)</p>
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
        data-tone="gym"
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
