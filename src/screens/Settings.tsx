import { useMemo, useRef, useState } from 'react'
import { ConfirmPopup } from '../components/ConfirmPopup'
import { DevTools } from '../components/DevTools'
import { IconPicker } from '../components/IconPicker'
import { Page } from '../components/Page'
import { SpotifyConnect } from '../components/SpotifyConnect'
import { BoardPick, ScoreNumber } from '../components/Scoreboard'
import { dateKey } from '../lib/dates'
import { useData, useSync } from '../lib/hooks'
import { usableItems } from '../lib/lift'
import { playlistLinks } from '../lib/playlist'
import { disconnectSpotify } from '../lib/spotify'
import {
  deleteWorkoutTemplate,
  downloadBackup,
  exerciseMap,
  importJSON,
  resetAll,
  setSettings,
} from '../lib/storage'
import { sendLoginCode, signOut, syncNow, verifyLoginCode } from '../lib/sync'
import { weekLeft } from '../lib/today'

const WEEKDAY_OPTIONS = [
  [1, 'T2'],
  [2, 'T3'],
  [3, 'T4'],
  [4, 'T5'],
  [5, 'T6'],
  [6, 'T7'],
  [0, 'CN'],
] as const

const GOALS = ['2', '3', '4', '5', '6', '7'].map((g): [string, string] => [g, g])

/** Việc xoá đang chờ xác nhận. */
type Asking = { kind: 'template'; id: string; name: string } | { kind: 'all' }

/** Trang cài đặt, mở từ nút góc phải màn Hôm nay. Con số to là mục tiêu tuần. */
export function Settings({ onBack, onSeeded }: { onBack: () => void; onSeeded: () => void }) {
  const data = useData()
  const sync = useSync()
  const signedIn = Boolean(sync.email)
  const s = data.settings
  const exById = useMemo(() => exerciseMap(data), [data])
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [asking, setAsking] = useState<Asking | null>(null)
  const templates = data.workoutTemplates ?? []

  const toggleWeekday = (d: number) => {
    const has = s.runDayWeekdays.includes(d)
    setSettings({
      runDayWeekdays: has
        ? s.runDayWeekdays.filter((x) => x !== d)
        : [...s.runDayWeekdays, d],
    })
  }

  return (
    <Page
      title="Cài đặt"
      onBack={onBack}
      tone="gym"
      board={
        <section className="sb" data-tone="gym">
          <h1 className="sb-title">Mục tiêu mỗi tuần</h1>
          <ScoreNumber value={String(s.weeklyGoal)} unit="buổi" />
          <p className="sb-note">{weekLeft(data, dateKey())}</p>
          <BoardPick
            label="Số buổi mỗi tuần"
            options={GOALS}
            value={String(s.weeklyGoal)}
            onChange={(goal) => setSettings({ weeklyGoal: Number(goal) })}
          />
        </section>
      }
    >
      <section className="set-sec">
        <div className="set-weight">
          <label htmlFor="s-weight">Cân nặng</label>
          <WeightInput value={s.weightKg} onChange={(weightKg) => setSettings({ weightKg })} />
          <span>kg</span>
        </div>
        <p className="ws-hint">Dùng để tính kcal khi chạy, đi bộ dốc và volume bài thể trọng.</p>
      </section>

      <section className="set-sec">
        <h2>Ngày chạy bộ</h2>
        <div className="sb-week set-days" role="group" aria-label="Ngày chạy bộ">
          {WEEKDAY_OPTIONS.map(([d, label]) => (
            <button
              key={d}
              aria-pressed={s.runDayWeekdays.includes(d)}
              onClick={() => toggleWeekday(d)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="ws-hint">Những ngày này màn Hôm nay tự chọn chạy bộ.</p>
      </section>

      <section className="set-sec">
        <h2>Buổi tập mẫu</h2>
        {templates.length === 0 ? (
          <p className="ws-hint">
            Chưa có buổi mẫu nào. Trong một buổi tập, bấm “Lưu thành buổi mẫu” để dùng lại.
          </p>
        ) : (
          <div className="list">
            {templates.map((t) => {
              const items = usableItems(t.items, exById)
              return (
                <div key={t.id} className="list-item">
                  <span className="grow">
                    <span className="sb-ex">{t.name}</span>
                    <span className="sb-sub">
                      {t.mode === 'gym' ? 'Gym' : 'Calisthenic'}, {items.length} bài,{' '}
                      {items.reduce((sum, i) => sum + i.sets, 0)} set
                    </span>
                  </span>
                  <button
                    className="set-del"
                    aria-label={`Xoá buổi mẫu ${t.name}`}
                    onClick={() => setAsking({ kind: 'template', id: t.id, name: t.name })}
                  >
                    Xoá
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="set-sec">
        <h2>Nhạc tập</h2>
        <PlaylistInput
          value={s.playlist ?? ''}
          onChange={(playlist) => setSettings({ playlist })}
        />
        {s.playlist && <SpotifyConnect clientId={s.spotifyClientId} />}
      </section>

      <IconPicker />

      <SyncCard />

      <section className="set-sec">
        <h2>Dữ liệu</h2>
        <p className="ws-hint">
          {signedIn
            ? 'Dữ liệu lưu trên máy và đồng bộ lên Supabase. Vẫn nên tải backup định kỳ.'
            : 'Dữ liệu chỉ nằm trên máy này. Xoá dữ liệu trình duyệt là mất, nên tải backup định kỳ hoặc đăng nhập đồng bộ ở trên.'}
        </p>
        <button className="sb-btn" onClick={downloadBackup}>
          Tải file backup
        </button>
        <button className="sb-btn" onClick={() => fileRef.current?.click()}>
          Nạp lại từ file backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const result = importJSON(await file.text())
            setMessage(result.ok ? 'Đã nạp lại dữ liệu từ backup.' : result.error)
            e.target.value = ''
          }}
        />
        {message && (
          <p className="ws-hint" role="status">
            {message}
          </p>
        )}
        <div className="ws-links">
          <DevTools onSeeded={onSeeded} />
          <button className="danger" onClick={() => setAsking({ kind: 'all' })}>
            Xoá toàn bộ dữ liệu
          </button>
        </div>
      </section>

      {asking?.kind === 'template' && (
        <ConfirmPopup
          title={`Xoá buổi mẫu “${asking.name}”?`}
          text="Các buổi đã tập theo mẫu này vẫn giữ nguyên."
          yes="Xoá buổi mẫu"
          onNo={() => setAsking(null)}
          onYes={() => {
            deleteWorkoutTemplate(asking.id)
            setAsking(null)
          }}
        />
      )}
      {asking?.kind === 'all' && (
        <ConfirmPopup
          title="Xoá toàn bộ dữ liệu?"
          text={`Buổi tập, bài tự thêm, buổi mẫu, số đo và dữ liệu ăn uống cũ ${
            signedIn ? 'trên máy này và trên tài khoản Supabase' : 'trên máy này'
          } sẽ mất, không khôi phục được.`}
          yes="Xoá toàn bộ"
          onNo={() => setAsking(null)}
          onYes={() => {
            resetAll()
            disconnectSpotify()
            setAsking(null)
            setMessage('Đã xoá toàn bộ dữ liệu.')
          }}
        />
      )}
    </Page>
  )
}

/** Dưới mức này là đang gõ dở ("6" của "61"), chưa phải cân nặng thật. */
const MIN_WEIGHT = 20

/** Xoá trắng để gõ lại thì chưa ghi gì — không thì cân nặng thành 0 trong lúc gõ. */
function WeightInput({ value, onChange }: { value: number; onChange: (kg: number) => void }) {
  /** đang gõ dở; null = hiện đúng số đã lưu */
  const [raw, setRaw] = useState<string | null>(null)
  return (
    <input
      id="s-weight"
      type="number"
      inputMode="decimal"
      step="0.1"
      min={MIN_WEIGHT}
      value={raw ?? value}
      onChange={(e) => {
        setRaw(e.target.value)
        const kg = Number(e.target.value)
        if (kg >= MIN_WEIGHT) onChange(kg)
      }}
      onBlur={() => setRaw(null)}
    />
  )
}

/** Chỉ lưu khi link đọc được hoặc ô đã xoá trắng; gõ dở thì giữ link cũ. */
function PlaylistInput({
  value,
  onChange,
}: {
  value: string
  onChange: (link: string | undefined) => void
}) {
  /** đang gõ dở; null = hiện đúng link đã lưu */
  const [raw, setRaw] = useState<string | null>(null)
  const bad = Boolean(raw?.trim()) && !playlistLinks(raw)
  return (
    <>
      <div className="field">
        <label htmlFor="s-playlist">Link playlist Spotify</label>
        <input
          id="s-playlist"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://open.spotify.com/playlist/…"
          value={raw ?? value}
          aria-invalid={bad || undefined}
          aria-describedby="s-playlist-hint"
          onChange={(e) => {
            const text = e.target.value
            setRaw(text)
            const links = playlistLinks(text)
            if (links) onChange(links.web)
            else if (!text.trim()) onChange(undefined)
          }}
          onBlur={() => {
            if (!bad) setRaw(null)
          }}
        />
      </div>
      <p id="s-playlist-hint" className={`ws-hint${bad ? ' warn' : ''}`}>
        {bad
          ? 'Đây không phải link playlist Spotify.'
          : value.startsWith('https://spotify.link/')
            ? 'Link rút gọn chỉ mở được playlist. Muốn bấm là phát thì dán link dạng open.spotify.com.'
            : value
              ? 'Biểu tượng Spotify ở góc phải trang buổi tập dùng playlist này.'
              : 'Trong Spotify, mở playlist, bấm Chia sẻ rồi Sao chép liên kết và dán vào đây.'}
      </p>
    </>
  )
}

const EMAIL_KEY = 'nutrition-tracker-login-email'

function readEmail(): string {
  try {
    return localStorage.getItem(EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

/**
 * Đăng nhập bằng mã gửi qua email, không dùng magic link: trên iPhone, link
 * trong mail mở ra Safari chứ không mở app đã cài lên màn hình chính, nên phiên
 * đăng nhập nằm nhầm chỗ. Gõ mã thì đăng nhập ngay trong app.
 */
function SyncCard() {
  const sync = useSync()
  const [email, setEmail] = useState(readEmail)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (!sync.configured) {
    return (
      <section className="set-sec">
        <h2>Đồng bộ Supabase</h2>
        <p className="ws-hint">
          Chưa cấu hình. Điền <b>VITE_SUPABASE_URL</b> và <b>VITE_SUPABASE_PUBLISHABLE_KEY</b>{' '}
          rồi build lại — làm theo SUPABASE.md trong mã nguồn.
        </p>
      </section>
    )
  }

  const run = async (task: () => Promise<string | null>, ok?: () => void) => {
    setBusy(true)
    setMessage(null)
    const error = await task()
    setBusy(false)
    if (error) setMessage(error)
    else ok?.()
  }

  if (!sync.email) {
    return (
      <section className="set-sec">
        <h2>Đồng bộ Supabase</h2>
        <p className="ws-hint">
          Đăng nhập để lưu dữ liệu lên Supabase và dùng trên nhiều máy. App vẫn chạy
          offline như cũ, có mạng thì tự đồng bộ.
        </p>
        <div className="field">
          <label htmlFor="sync-email">Email</label>
          <input
            id="sync-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setSent(false)
            }}
            placeholder="ban@email.com"
          />
        </div>
        {sent && (
          <div className="field">
            <label htmlFor="sync-code">Mã trong email</label>
            <input
              id="sync-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              autoFocus
            />
          </div>
        )}
        {sent ? (
          <>
            <button
              className="sb-btn main"
              data-tone="gym"
              disabled={busy || code.length < 6}
              onClick={() => run(() => verifyLoginCode(email.trim(), code))}
            >
              {busy ? 'Đang kiểm tra…' : 'Đăng nhập'}
            </button>
            <button
              className="sb-btn"
              disabled={busy}
              onClick={() => run(() => sendLoginCode(email.trim()))}
            >
              Gửi lại mã
            </button>
          </>
        ) : (
          <button
            className="sb-btn main"
              data-tone="gym"
            disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())}
            onClick={() =>
              run(
                () => sendLoginCode(email.trim()),
                () => {
                  setSent(true)
                  setCode('')
                  try {
                    localStorage.setItem(EMAIL_KEY, email.trim())
                  } catch {
                    // không nhớ được email thì lần sau gõ lại, không sao
                  }
                },
              )
            }
          >
            {busy ? 'Đang gửi…' : 'Gửi mã đăng nhập'}
          </button>
        )}
        {message && (
          <p className="ws-hint warn" role="alert">
            {message}
          </p>
        )}
      </section>
    )
  }

  const statusText =
    sync.status === 'syncing'
      ? 'Đang đồng bộ…'
      : sync.status === 'offline'
        ? 'Mất mạng. Dữ liệu vẫn lưu trên máy, có mạng lại sẽ tự đẩy lên.'
        : sync.status === 'error'
          ? `Lỗi đồng bộ: ${sync.error ?? 'không rõ'}`
          : sync.pending > 0
            ? `Còn ${sync.pending} mục chờ đẩy lên.`
            : sync.lastSyncAt
              ? `Đã đồng bộ lúc ${new Date(sync.lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}.`
              : 'Đã đăng nhập.'

  return (
    <section className="set-sec">
      <h2>Đồng bộ Supabase</h2>
      <p className="sb-ex">{sync.email}</p>
      <p className={`ws-hint${sync.status === 'error' ? ' warn' : ''}`}>{statusText}</p>
      <div className="grid2">
        <button
          className="sb-btn"
          disabled={sync.status === 'syncing'}
          onClick={() => void syncNow()}
        >
          Đồng bộ ngay
        </button>
        <button className="sb-btn" onClick={() => void signOut()}>
          Đăng xuất
        </button>
      </div>
      <p className="ws-hint">
        Đăng xuất chỉ ngắt đồng bộ, dữ liệu trên máy giữ nguyên.
      </p>
    </section>
  )
}
