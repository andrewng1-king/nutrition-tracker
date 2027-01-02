import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useData } from '../lib/hooks'
import { shareData, type ShareFocus } from '../lib/share'
import {
  CARDS,
  cardReady,
  cardSize,
  drawCard,
  firstPalette,
  isClear,
  loadCardFonts,
  type CardId,
  type DrawOptions,
  type Format,
  type Photo,
  type Toggle,
} from '../lib/shareCards'
import {
  canShareFiles,
  canvasFile,
  isIOS,
  readPhoto,
  saveFile,
  shareFile,
} from '../lib/shareFile'
import { exerciseMap } from '../lib/storage'
import { IconCheck, IconDownload, IconShare } from './icons'
import { Page } from './Page'

type Tab = 'style' | 'color' | 'data' | 'size'

const TABS: [Tab, string][] = [
  ['style', 'Kiểu'],
  ['color', 'Màu'],
  ['data', 'Số liệu'],
  ['size', 'Khổ'],
]

const FORMATS: [Format, string, string][] = [
  ['story', 'Story', '9:16'],
  ['post', 'Bài đăng', '4:5'],
]

/** Bề ngang ảnh xuất: 1080 × 1920 hoặc 1080 × 1350. */
const EXPORT_WIDTH = 1080
const PREVIEW_WIDTH = 810
const THUMB_WIDTH = 190
/** Ngừng chỉnh từng này thì dựng sẵn ảnh, để lúc chạm Chia sẻ là có ngay. */
const SETTLE_MS = 250
const SWIPE = 40

function CardCanvas({
  options,
  width,
  label,
}: {
  options: DrawOptions
  width: number
  label?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (ref.current) drawCard(ref.current, options, width)
  }, [options, width])
  return (
    <canvas
      ref={ref}
      data-clear={isClear(options) || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

/** Kiểu mở ra đầu tiên, hợp với nơi bấm Chia sẻ. */
const firstCard = (focus: ShareFocus): CardId =>
  focus === 'month' ? 'month' : focus === 'run' ? 'track' : 'score'

/**
 * Chỉnh và chia sẻ thẻ: chọn kiểu, màu, số liệu, khổ. Chữ trên thẻ là tiếng Anh. Ảnh
 * dựng ngay trên máy; ảnh nền người dùng chọn không được lưu lại và không gửi đi đâu.
 */
export function ShareStudio({
  date,
  focus,
  onClose,
}: {
  date: string
  focus: ShareFocus
  onClose: () => void
}) {
  const data = useData()
  const shared = useMemo(
    () => shareData(data, date, focus, exerciseMap(data)),
    [data, date, focus],
  )
  const ready = CARDS.filter((c) => cardReady(c.id, shared))
  const [picked, setPicked] = useState<CardId>(() => firstCard(focus))
  const card = ready.find((c) => c.id === picked) ?? ready[0]

  const [tab, setTab] = useState<Tab>('style')
  const [format, setFormat] = useState<Format>('story')
  const [month, setMonth] = useState(0)
  const [palettes, setPalettes] = useState<Partial<Record<CardId, number | 'clear'>>>({})
  const [off, setOff] = useState<Partial<Record<CardId, Partial<Record<Toggle, boolean>>>>>({})
  const [photo, setPhoto] = useState<Photo>()
  const [message, setMessage] = useState('')
  const [fonts, setFonts] = useState(false)
  const [file, setFile] = useState<File>()

  const names = (shared.session?.items ?? []).map((i) => i.name + i.short.toUpperCase()).join('')
  useEffect(() => {
    let alive = true
    void loadCardFonts(names).then(() => alive && setFonts(true))
    return () => {
      alive = false
    }
  }, [names])

  const optionsFor = (id: CardId, f: Format): DrawOptions => ({
    card: id,
    data: shared,
    month,
    preferRun: focus === 'run',
    palette: palettes[id] ?? firstPalette(id, shared, focus === 'run'),
    off: off[id] ?? {},
    format: f,
    photo: id === 'photo' ? photo : undefined,
  })
  const options = useMemo(
    () => card && optionsFor(card.id, format),
    [card, shared, month, focus, palettes, off, format, photo],
  )
  // Ảnh nhỏ không cần vẽ lại khi bật tắt từng số liệu, chỉ khi đổi màu, tháng hoặc ảnh nền.
  const thumbs = useMemo(
    () => ready.map((c) => ({ ...optionsFor(c.id, 'post'), off: {} })),
    [shared, month, focus, palettes, photo],
  )

  useEffect(() => {
    setFile(undefined)
    if (!fonts || !options) return
    let alive = true
    const timer = setTimeout(() => {
      const canvas = document.createElement('canvas')
      drawCard(canvas, options, EXPORT_WIDTH)
      const withPhoto = options.card === 'photo' && !isClear(options)
      canvasFile(canvas, `workout-${options.card}-${date}`, withPhoto).then(
        (f) => alive && setFile(f),
        () => alive && setMessage('Không dựng được ảnh. Hãy thử lại.'),
      )
    }, SETTLE_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [options, fonts, date])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3200)
    return () => clearTimeout(timer)
  }, [message])

  const [shares] = useState(canShareFiles)
  const [ios] = useState(isIOS)
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ x: number; y: number; from?: Photo }>()

  const share = async () => {
    if (!file) return
    const result = await shareFile(file)
    if (result === 'retry') setMessage('Chạm Chia sẻ thêm lần nữa.')
    else if (result === 'failed') setMessage('Máy không mở được bảng chia sẻ.')
  }
  const save = () => {
    if (!file) return
    saveFile(file)
    setMessage('Đã tải ảnh xuống.')
  }

  const pickPhoto = async (f: File) => {
    try {
      setPhoto({ image: await readPhoto(f), x: 0.5, y: 0.5 })
      if (palettes.photo === 'clear') setPalettes({ ...palettes, photo: 0 })
    } catch {
      setMessage('Không đọc được ảnh này.')
    }
  }

  const movable = card?.id === 'photo' && options && !isClear(options) ? photo : undefined
  const step = (dir: 1 | -1) => {
    const at = ready.findIndex((c) => c.id === card.id)
    setPicked(ready[(at + dir + ready.length) % ready.length].id)
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return
    drag.current = { x: e.clientX, y: e.clientY, from: movable }
    if (movable) e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const from = drag.current?.from
    if (!from) return
    const box = e.currentTarget.querySelector('canvas')!.getBoundingClientRect()
    const { image } = from
    const k = Math.max(box.width / image.width, box.height / image.height)
    const moved = (start: number, by: number, spare: number) =>
      spare < 1 ? start : Math.min(1, Math.max(0, start - by / spare))
    setPhoto({
      image,
      x: moved(from.x, e.clientX - drag.current!.x, image.width * k - box.width),
      y: moved(from.y, e.clientY - drag.current!.y, image.height * k - box.height),
    })
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    drag.current = undefined
    if (!start || start.from) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) > SWIPE) step(dx < 0 ? 1 : -1)
  }

  const hidden = (card && off[card.id]) ?? {}
  const size = cardSize(format)

  return (
    <Page
      title="Chia sẻ"
      onBack={onClose}
      tone="gym"
      footer={
        card && (
          <div className="share-foot">
            {!(ios && shares) && (
              <button
                className={shares ? 'sb-btn' : 'sb-btn main'}
                data-tone={shares ? undefined : 'gym'}
                disabled={!file}
                onClick={save}
              >
                <IconDownload className="ico" />
                Lưu ảnh
              </button>
            )}
            {shares && (
              <button className="sb-btn main" data-tone="gym" disabled={!file} onClick={share}>
                <IconShare className="ico" />
                {ios ? 'Lưu hoặc chia sẻ' : 'Chia sẻ'}
              </button>
            )}
          </div>
        )
      }
    >
      {!card || !options ? (
        <p className="today-hint">Chưa có buổi tập nào để chia sẻ. Tập xong một buổi rồi quay lại.</p>
      ) : (
        <div className="share">
          <div
            className="share-stage"
            data-photo={movable ? true : undefined}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => (drag.current = undefined)}
          >
            {fonts && (
              <CardCanvas
                key={format}
                options={options}
                width={PREVIEW_WIDTH}
                label={`Ảnh chia sẻ kiểu ${card.label}, ${EXPORT_WIDTH} × ${(size.h / size.w) * EXPORT_WIDTH}`}
              />
            )}
            {card.id === 'photo' && (
              <button className="share-photo" onClick={() => input.current?.click()}>
                {photo ? 'Đổi ảnh' : 'Chọn ảnh của bạn'}
              </button>
            )}
            <p className="share-msg" role="status">
              {message && <span>{message}</span>}
            </p>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void pickPhoto(f)
            }}
          />

          <div className="share-tabs" role="group" aria-label="Chỉnh thẻ">
            {TABS.map(([key, label]) => (
              <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          <div className="share-panel">
            {tab === 'style' && (
              <div className="share-styles">
                {ready.map((c, i) => (
                  <button
                    key={c.id}
                    aria-pressed={c.id === card.id}
                    ref={(el) => {
                      if (el && c.id === card.id) el.scrollIntoView({ block: 'nearest', inline: 'center' })
                    }}
                    onClick={() => setPicked(c.id)}
                  >
                    {fonts ? <CardCanvas options={thumbs[i]} width={THUMB_WIDTH} /> : <i />}
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {tab === 'color' && (
              <div className="share-row">
                {card.palettes.map((p, i) => (
                  <button
                    key={i}
                    className="share-color"
                    aria-label={`Màu ${i + 1}`}
                    aria-pressed={options.palette === i}
                    style={{ background: card.id === 'photo' ? p.hot : p.bg }}
                    onClick={() => setPalettes({ ...palettes, [card.id]: i })}
                  >
                    {card.id !== 'photo' && (
                      <i
                        style={{
                          background:
                            card.id === 'receipt' ? '#fffef9' : (p.hot ?? p.acts?.gym ?? p.ink),
                        }}
                      />
                    )}
                  </button>
                ))}
                <button
                  className="share-color"
                  data-clear="true"
                  aria-label="Nền trong suốt"
                  aria-pressed={options.palette === 'clear'}
                  onClick={() => setPalettes({ ...palettes, [card.id]: 'clear' })}
                />
              </div>
            )}
            {tab === 'data' && (
              <div className="share-row">
                {card.id === 'month' &&
                  shared.months.length > 1 &&
                  shared.months.map((m, i) => (
                    <button
                      key={m.key}
                      className="chip"
                      aria-pressed={month === i}
                      onClick={() => setMonth(i)}
                    >
                      Tháng {Number(m.key.slice(5))}
                    </button>
                  ))}
                {card.toggles.map(([key, label]) => (
                  <button
                    key={key}
                    className="chip"
                    aria-pressed={!hidden[key]}
                    onClick={() =>
                      setOff({ ...off, [card.id]: { ...hidden, [key]: !hidden[key] } })
                    }
                  >
                    {!hidden[key] && <IconCheck className="ico" />}
                    {label}
                  </button>
                ))}
              </div>
            )}
            {tab === 'size' && (
              <div className="share-row wide">
                {FORMATS.map(([key, label, ratio]) => (
                  <button
                    key={key}
                    className="share-size"
                    aria-pressed={format === key}
                    onClick={() => setFormat(key)}
                  >
                    <i data-format={key} />
                    <span>
                      <b>{label}</b>
                      {ratio}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Page>
  )
}
