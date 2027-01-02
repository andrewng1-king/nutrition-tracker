import { useEffect, useRef, useState } from 'react'
import { IconGrip, IconPause, IconPlay, IconPlus, IconSettings } from '../components/icons'
import { Page } from '../components/Page'
import { Popup } from '../components/Popup'
import { SongBox } from '../components/SongBox'
import { useTone } from '../components/Scoreboard'
import { SpotifyConnect, SpotifyReconnect } from '../components/SpotifyConnect'
import { useSetDrag } from '../components/useSetDrag'
import { isPhone, useData, useNowPlaying, useSpotify } from '../lib/hooks'
import {
  arrange,
  byName,
  moveItem,
  playlistId,
  playlistUri,
  playlistWeb,
  type Playlist,
} from '../lib/playlist'
import {
  SpotifyError,
  disconnectSpotify,
  isContext,
  isHere,
  loadPlaylists,
  pauseMusic,
  playPlaylist,
  restartSong,
  type SpotifyProblem,
} from '../lib/spotify'
import { setSettings } from '../lib/storage'

const asError = (e: unknown) => (e instanceof SpotifyError ? e : new SpotifyError('refused', String(e)))

/** Tab Spotify: mỗi playlist một ô, bấm là phát, bấm nữa là dừng. Ô lớn trên cùng là bài tủ. */
export function Music() {
  useTone('music')
  const { connected, canList, lists } = useSpotify()
  const settings = useData().settings
  const [setup, setSetup] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const workoutId = playlistId(settings.playlist)
  const ready = connected && canList
  const { song, rest } = arrange(
    lists ?? [],
    settings.songPlaylist,
    workoutId,
    settings.playlistOrder,
  )

  const load = useRef(() => {})
  load.current = () => {
    setLoadError(false)
    loadPlaylists(workoutId).catch(() => setLoadError(true))
  }
  useEffect(() => {
    if (ready) load.current()
  }, [ready])

  return (
    <div className="today plain music">
      <header className="music-head">
        <h1 className="sb-title">{ready ? 'Nghe gì hôm nay?' : 'Spotify'}</h1>
        {ready && (
          <button onClick={() => setSetup(true)} aria-label="Cài đặt Spotify">
            <IconSettings className="ico" />
          </button>
        )}
      </header>

      {!connected ? (
        <section className="music-connect">
          <SpotifyConnect clientId={settings.spotifyClientId} />
        </section>
      ) : !canList ? (
        <section className="music-connect">
          <SpotifyReconnect />
        </section>
      ) : lists ? (
        <Tiles song={song} rest={rest} onPickSong={() => setSetup(true)} />
      ) : loadError ? (
        <section className="music-connect">
          <p className="ws-hint" role="alert">
            Chưa tải được playlist. Kiểm tra mạng rồi thử lại.
          </p>
          <button className="sb-btn" onClick={() => load.current()}>
            Thử lại
          </button>
        </section>
      ) : (
        <p className="ws-hint music-connect" role="status">
          Đang tải playlist…
        </p>
      )}

      {setup && ready && (
        <Setup
          lists={lists ?? []}
          song={song}
          rest={rest}
          sorted={Boolean(settings.playlistOrder)}
          onClose={() => setSetup(false)}
        />
      )}
    </div>
  )
}

function Tiles({
  song,
  rest,
  onPickSong,
}: {
  song: Playlist | undefined
  rest: Playlist[]
  onPickSong: () => void
}) {
  const now = useNowPlaying()
  const phone = isPhone()
  /** ô vừa bấm: vẽ ngay kết quả mong muốn, không đợi Spotify trả lời */
  const [target, setTarget] = useState<{ id: string; on: boolean } | null>(null)
  const [problem, setProblem] = useState<{ list: Playlist; error: SpotifyError } | null>(null)

  const isOn = (id: string) =>
    target
      ? target.on && target.id === id
      : Boolean(now?.playing && isHere(now, phone) && isContext(now, id))

  /** Chạy một lệnh phát, ô sáng lên ngay. Trả về lỗi nếu có. */
  const attempt = async (list: Playlist, action: () => Promise<unknown>) => {
    setTarget({ id: list.id, on: true })
    try {
      await action()
      setProblem(null)
    } catch (e) {
      const error = asError(e)
      // mất đăng nhập thì cả màn đổi sang phần kết nối, không cần hộp thoại
      if (error.problem !== 'login') setProblem({ list, error })
      return error
    } finally {
      setTarget(null)
    }
  }

  const play = (list: Playlist, keepOther = false) =>
    attempt(list, () => playPlaylist(list.id, phone, { keepOther, repeat: list.id === song?.id }))

  // Hộp thoại vẫn có link, phòng khi trình duyệt chặn việc tự mở app khác.
  const wakeSpotify = (list: Playlist, error: SpotifyError | undefined) => {
    if (phone && (error?.problem === 'asleep' || error?.problem === 'offline')) {
      location.href = playlistUri(list.id)
    }
  }

  const songNow = song && isHere(now, phone) && isContext(now, song.id) ? now : null
  const restart = async (list: Playlist) => {
    if (target) return
    wakeSpotify(
      list,
      await (songNow ? attempt(list, () => restartSong(list.id, phone)) : play(list)),
    )
  }

  const toggle = async (list: Playlist) => {
    if (target) return
    if (isOn(list.id)) {
      setTarget({ id: list.id, on: false })
      try {
        await pauseMusic()
      } catch (e) {
        setProblem({ list, error: asError(e) })
      } finally {
        setTarget(null)
      }
      return
    }
    wakeSpotify(list, await play(list))
  }

  // Spotify ngủ thì người dùng được đưa sang đó đánh thức; quay lại đây là phát luôn.
  const waiting = problem?.error.problem === 'asleep' ? problem.list : null
  const back = useRef(() => {})
  back.current = () => {
    if (waiting && !target && document.visibilityState === 'visible') void play(waiting, true)
  }
  useEffect(() => {
    const onBack = () => back.current()
    document.addEventListener('visibilitychange', onBack)
    return () => document.removeEventListener('visibilitychange', onBack)
  }, [])

  // Nhạc lên rồi, dù muộn hay do bấm trong Spotify, thì hộp thoại hết việc.
  const asleepId = waiting?.id
  const waitingIsOn = Boolean(
    asleepId && now?.playing && isHere(now, phone) && isContext(now, asleepId),
  )
  useEffect(() => {
    if (waitingIsOn) setProblem(null)
  }, [waitingIsOn])

  const tile = (list: Playlist) => {
    const on = isOn(list.id)
    return (
      <button
        key={list.id}
        className="music-tile"
        data-on={on || undefined}
        aria-label={`${on ? 'Tạm dừng' : 'Phát'} ${list.name}`}
        aria-busy={target?.id === list.id || undefined}
        onClick={() => void toggle(list)}
      >
        <span className="music-name">{list.name}</span>
        {on ? <IconPause className="music-ico" /> : <IconPlay className="music-ico" />}
      </button>
    )
  }

  return (
    <>
      <div className="music-grid">
        {song ? (
          <SongBox
            name={song.name}
            on={isOn(song.id)}
            busy={target?.id === song.id}
            now={songNow}
            onToggle={() => void toggle(song)}
            onRestart={() => void restart(song)}
          />
        ) : (
          <button className="music-tile big" onClick={onPickSong}>
            <span className="music-name">Chọn bài tủ</span>
            <IconPlus className="music-ico" />
          </button>
        )}
        {rest.map((list) => tile(list))}
      </div>

      {problem && (
        <Popup label="Chưa điều khiển được nhạc" onClose={() => setProblem(null)}>
          <p className="pop-title">{PROBLEMS[problem.error.problem][0]}</p>
          <p className="pop-text">
            {PROBLEMS[problem.error.problem][1]}
            {problem.error.problem === 'refused' && ` (${problem.error.message})`}
          </p>
          <a
            className="btn primary full"
            href={phone ? playlistUri(problem.list.id) : playlistWeb(problem.list.id)}
            target={phone ? undefined : '_blank'}
            rel="noreferrer"
          >
            Mở Spotify
          </a>
          <button className="btn full" onClick={() => setProblem(null)}>
            Đóng
          </button>
        </Popup>
      )}
    </>
  )
}

const PROBLEMS: Record<SpotifyProblem, [title: string, text: string]> = {
  asleep: ['Spotify đang ngủ', 'Mở Spotify rồi quay lại đây, nhạc sẽ tự phát.'],
  offline: ['Không gọi được Spotify', 'Mạng yếu hoặc đang mất. Bấm phát trong app Spotify nhé.'],
  login: ['Cần kết nối lại Spotify', 'Lượt đăng nhập đã hết hạn.'],
  premium: ['Cần Spotify Premium', 'Spotify chỉ cho tài khoản Premium phát nhạc từ app khác.'],
  refused: ['Spotify từ chối lệnh này', 'Thử lại, hoặc bấm phát trong app Spotify.'],
}

/** Chọn playlist cho ô lớn, xếp thứ tự lưới, và ngắt kết nối. */
function Setup({
  lists,
  song,
  rest,
  sorted,
  onClose,
}: {
  lists: Playlist[]
  song: Playlist | undefined
  rest: Playlist[]
  /** người dùng đã tự xếp thứ tự */
  sorted: boolean
  onClose: () => void
}) {
  const [picking, setPicking] = useState(!song)
  return (
    <Page title="Spotify" onBack={onClose} tone="music">
      <section className="set-sec first">
        <h2>Bài tủ</h2>
        {picking ? (
          <>
            <p className="ws-hint">
              Ô lớn phát một playlist và lặp lại. Để nó là một bài, kể cả file nhạc riêng trên máy:
              trong Spotify tạo playlist chỉ có bài đó, đặt tên theo bài, rồi chọn ở đây.
            </p>
            <div className="list" role="group" aria-label="Playlist cho ô lớn">
              {lists.map((l) => {
                const picked = l.id === song?.id
                return (
                  <button
                    key={l.id}
                    className="list-item music-pick"
                    aria-pressed={picked}
                    onClick={() => {
                      setSettings({ songPlaylist: picked ? undefined : l.id })
                      if (!picked) onClose()
                    }}
                  >
                    <span className="grow sb-ex">{l.name}</span>
                    {picked && <span className="music-picked">Đang chọn</span>}
                  </button>
                )
              })}
            </div>
          </>
        ) : (
          <div className="list-item">
            <span className="grow sb-ex">{song?.name}</span>
            <button className="sb-btn small" onClick={() => setPicking(true)}>
              Đổi
            </button>
          </div>
        )}
      </section>
      {rest.length > 1 && <Order lists={rest} sorted={sorted} />}
      <section className="set-sec">
        <h2>Kết nối</h2>
        <p className="ws-hint">Spotify bắt kết nối lại sau mỗi 6 tháng.</p>
        <button
          className="sb-btn"
          onClick={() => {
            disconnectSpotify()
            onClose()
          }}
        >
          Ngắt kết nối Spotify
        </button>
      </section>
    </Page>
  )
}

function Order({ lists, sorted }: { lists: Playlist[]; sorted: boolean }) {
  const save = (next: Playlist[]) => setSettings({ playlistOrder: next.map((l) => l.id) })
  const move = (from: number, to: number) => {
    if (to >= 0 && to < lists.length) save(moveItem(lists, from, to))
  }
  const sort = useSetDrag({ onLift: () => {}, onMove: move, holdMs: 0 })

  return (
    <section className="set-sec">
      <h2>Thứ tự playlist</h2>
      <p className="ws-hint">Nắm hai vạch bên phải rồi kéo lên hoặc xuống.</p>
      <div className="music-sorts">
        <button className="sb-btn small" onClick={() => save(byName(lists))}>
          Xếp A–Z
        </button>
        {sorted && (
          <button className="sb-btn small" onClick={() => setSettings({ playlistOrder: undefined })}>
            Như trong Spotify
          </button>
        )}
      </div>
      <div className="list music-order" data-dragging={sort.drag ? true : undefined}>
        {lists.map((l, i) => {
          const dy = sort.offsetOf(i)
          return (
            <div
              key={l.id}
              ref={sort.blockRef(i)}
              className="list-item music-sort"
              data-lifted={sort.drag?.from === i || undefined}
              style={dy === undefined ? undefined : { transform: `translateY(${dy}px)` }}
            >
              <span className="grow sb-ex">{l.name}</span>
              <button
                className="music-grip"
                aria-label={`Đổi chỗ ${l.name}: kéo, hoặc phím mũi tên lên xuống`}
                {...sort.indexProps(i)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                  if (!step) return
                  e.preventDefault()
                  move(i, i + step)
                }}
              >
                <IconGrip className="ico" />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
