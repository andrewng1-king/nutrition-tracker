import type { Act } from './history'
import {
  en,
  longDate,
  plural,
  shortDateEn,
  type ShareData,
  type ShareMonth,
  type ShareRun,
  type ShareSession,
} from './share'

/*
 * Tám kiểu thẻ chia sẻ, vẽ thẳng lên canvas: ảnh xem trước và ảnh xuất ra là cùng một
 * hàm, nên thấy sao lưu ra vậy. Toạ độ tính trên khung 540 × 960; xuất ở tỉ lệ 2 ra đúng
 * 1080 × 1920. Nội dung nằm trong y 125–790: vùng Story không bị nút của Instagram che,
 * và cắt về 4:5 vẫn còn nguyên.
 */

export type CardId =
  | 'score'
  | 'plate'
  | 'receipt'
  | 'blocks'
  | 'scooter'
  | 'photo'
  | 'track'
  | 'month'

export type Format = 'story' | 'post'
export type Toggle = 'date' | 'list' | 'note'

export interface Palette {
  bg: string
  ink: string
  /** màu thứ hai: đĩa tạ, băng dán */
  hot?: string
  hotInk?: string
  acts?: Record<Act, string>
}

const INK = '#0d1406'
const WHITE = '#ffffff'

export interface Card {
  id: CardId
  /** tên trong giao diện chỉnh thẻ */
  label: string
  palettes: Palette[]
  toggles: [Toggle, string][]
  /** hình tràn mép: khổ 4:5 cắt bớt thay vì thu nhỏ */
  bleed?: boolean
}

const DATE: [Toggle, string] = ['date', 'Ngày']
const LIST: [Toggle, string] = ['list', 'Từng bài']

export const CARDS: Card[] = [
  {
    id: 'score',
    label: 'Bảng điểm',
    palettes: [
      { bg: '#c8ff4d', ink: INK },
      { bg: '#5aa9ff', ink: INK },
      { bg: '#ff9d2e', ink: INK },
      { bg: '#e6ebe2', ink: INK },
    ],
    toggles: [DATE, LIST, ['note', 'So lần trước']],
  },
  {
    id: 'plate',
    label: 'Đĩa tạ',
    palettes: [
      { bg: '#dfe3e5', ink: '#15181a', hot: '#1d4fd7', hotInk: WHITE },
      { bg: '#15181a', ink: WHITE, hot: '#d7263d', hotInk: WHITE },
      { bg: '#ffffff', ink: '#15181a', hot: '#ffc61a', hotInk: '#15181a' },
      { bg: '#dfe3e5', ink: '#15181a', hot: '#187a47', hotInk: WHITE },
    ],
    toggles: [DATE, ['note', '1RM ước tính']],
  },
  {
    id: 'receipt',
    label: 'Hoá đơn',
    palettes: [
      { bg: '#ffd02e', ink: '#17150f' },
      { bg: '#ff6a3d', ink: '#17150f' },
      { bg: '#2c5cff', ink: '#17150f' },
      { bg: '#17150f', ink: '#17150f' },
    ],
    toggles: [DATE, LIST, ['note', 'So lần trước']],
  },
  {
    id: 'blocks',
    label: 'Khối chữ',
    palettes: [
      { bg: '#ff8fd0', ink: '#14060f' },
      { bg: '#f2f2f0', ink: '#14060f' },
      { bg: '#ff5a36', ink: '#14060f' },
      { bg: '#111111', ink: WHITE },
    ],
    toggles: [DATE, ['note', 'Chú thích']],
  },
  {
    id: 'scooter',
    label: 'Xe máy',
    palettes: [
      { bg: '#0c4a38', ink: '#f6ef63' },
      { bg: '#2b1a6b', ink: WHITE },
      { bg: '#ffe45c', ink: '#0c4a38' },
      { bg: '#f4f4f1', ink: '#0c4a38' },
    ],
    toggles: [DATE, ['note', 'Cách tính']],
  },
  {
    id: 'photo',
    label: 'Nhãn dán',
    palettes: [
      { bg: '#1a1d1a', ink: INK, hot: '#c8ff4d' },
      { bg: '#1a1d1a', ink: INK, hot: '#5aa9ff' },
      { bg: '#1a1d1a', ink: INK, hot: '#ff9d2e' },
      { bg: '#1a1d1a', ink: INK, hot: '#ff8fd0' },
    ],
    toggles: [DATE, ['note', 'Dòng phụ']],
    bleed: true,
  },
  {
    id: 'track',
    label: 'Đường chạy',
    palettes: [
      { bg: '#d8432a', ink: WHITE },
      { bg: '#1f5fe0', ink: WHITE },
      { bg: '#1c1c1c', ink: WHITE },
      { bg: '#237052', ink: WHITE },
    ],
    toggles: [DATE, ['note', 'Giờ và pace']],
    bleed: true,
  },
  {
    id: 'month',
    label: 'Một tháng',
    palettes: [
      {
        bg: '#0b0d0a',
        ink: WHITE,
        acts: { gym: '#c8ff4d', run: '#5aa9ff', calisthenic: '#ff9d2e', walk: '#e6ebe2' },
      },
      {
        bg: '#f1f1ec',
        ink: '#0b0d0a',
        acts: { gym: '#0b0d0a', run: '#2c5cff', calisthenic: '#ff5a36', walk: '#8b918a' },
      },
      {
        bg: '#2a1e5c',
        ink: WHITE,
        acts: { gym: '#ffe45c', run: '#ff8fd0', calisthenic: '#ff9d2e', walk: '#cfc8ee' },
      },
    ],
    toggles: [['note', 'Tổng tạ và km']],
  },
]

/** Màu mở đầu: thẻ dùng cho mọi loại tập thì giữ đúng màu của loại đó trong app. */
export function firstPalette(id: CardId, d: ShareData, preferRun: boolean): number {
  if (id !== 'score' && id !== 'photo') return 0
  if (d.run && (preferRun || !d.session)) return 1
  return d.session?.unit === 'reps' ? 2 : 0
}

export const KG_PER_SCOOTER = 100
const scooters = (s: ShareSession) => (s.unit === 'kg' ? Math.round(s.total / KG_PER_SCOOTER) : 0)

/** Thẻ nào vẽ được với số liệu đang có. */
export function cardReady(id: CardId, d: ShareData): boolean {
  switch (id) {
    case 'score':
    case 'photo':
      return Boolean(d.session || d.run)
    case 'plate':
      return Boolean(d.session?.top)
    case 'receipt':
    case 'blocks':
      return Boolean(d.session && d.session.total > 0)
    case 'scooter':
      return Boolean(d.session && scooters(d.session) > 0)
    case 'track':
      return Boolean(d.run)
    case 'month':
      return d.months.length > 0
  }
}

/** Ảnh của người dùng, đã thu nhỏ; x và y từ 0 tới 1 là phần ảnh được giữ lại khi cắt. */
export interface Photo {
  image: HTMLCanvasElement
  x: number
  y: number
}

export interface DrawOptions {
  card: CardId
  data: ShareData
  month: number
  /** mở từ buổi chạy: thẻ dùng được cho cả hai thì lấy số của buổi chạy */
  preferRun: boolean
  palette: number | 'clear'
  off: Partial<Record<Toggle, boolean>>
  format: Format
  photo?: Photo
}

type Ctx = CanvasRenderingContext2D
type Font = (size: number, weight?: number) => string

const VN: Font = (s, w = 600) => `${w} ${s}px "Be Vietnam Pro", system-ui, sans-serif`
const BC: Font = (s, w = 700) => `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`
const MONO: Font = (s, w = 500) => `${w} ${s}px "JetBrains Mono", ui-monospace, monospace`
const WIDE: Font = (s, w = 800) => `${w} ${s}px "Unbounded", "Arial Black", sans-serif`
const TALL: Font = (s) => `400 ${s}px "League Gothic", "Arial Narrow", sans-serif`

/** Canvas không tự chờ font: nạp đủ rồi mới vẽ, `text` để kéo cả phần chữ có dấu của tên bài. */
export function loadCardFonts(text: string): Promise<unknown> {
  const fonts = [
    VN(20, 600),
    VN(20, 700),
    VN(20, 800),
    BC(20),
    MONO(20, 500),
    MONO(20, 700),
    MONO(20, 800),
    WIDE(20, 500),
    WIDE(20, 800),
    TALL(20),
  ]
  return Promise.all(fonts.map((f) => document.fonts.load(f, `A0 ${text}`).catch(() => [])))
}

interface TextOptions {
  align?: 'left' | 'right' | 'center'
  /** giãn chữ tính theo cỡ chữ; Safari không có `ctx.letterSpacing` nên tự xếp từng chữ */
  track?: number
  max?: number
  color?: string
}

const sizeOf = (font: string) => Number(/([\d.]+)px/.exec(font)![1])

function widthOf(c: Ctx, text: string, font: string, track = 0): number {
  c.font = font
  return c.measureText(text).width + track * sizeOf(font) * Math.max(0, [...text].length - 1)
}

/** Cắt bớt chữ cho vừa bề ngang, kèm dấu ba chấm. */
function clip(c: Ctx, text: string, font: string, max: number, track = 0): string {
  if (widthOf(c, text, font, track) <= max) return text
  const chars = [...text]
  while (chars.length > 1 && widthOf(c, `${chars.join('').trimEnd()}…`, font, track) > max) {
    chars.pop()
  }
  return `${chars.join('').trimEnd()}…`
}

/** `y` là chân chữ. Trả về bề ngang đã vẽ. */
function put(c: Ctx, raw: string, x: number, y: number, font: string, o: TextOptions = {}): number {
  const track = o.track ?? 0
  const text = o.max ? clip(c, raw, font, o.max, track) : raw
  const width = widthOf(c, text, font, track)
  const left = o.align === 'right' ? x - width : o.align === 'center' ? x - width / 2 : x
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  if (o.color) c.fillStyle = o.color
  if (!track) {
    c.fillText(text, left, y)
  } else {
    // Đo theo đoạn đầu chuỗi để giữ nguyên kerning giữa các chữ.
    let before = ''
    ;[...text].forEach((ch, i) => {
      const at = c.measureText(before + ch).width - c.measureText(ch).width
      c.fillText(ch, left + at + i * track * sizeOf(font), y)
      before += ch
    })
  }
  return width
}

/** Cỡ chữ lớn nhất không vượt `size` mà vẫn vừa `max`. */
function fit(c: Ctx, text: string, font: Font, size: number, max: number, track = 0): number {
  return Math.min(size, (size * max) / widthOf(c, text, font(size), track))
}

const MARK =
  'M110.6 200L174.6 200L158.8 312L94.8 312zM198.7 156L262.7 156L234.6 356L170.6 356zM287.5 108L351.5 108L309.9 404L245.9 404zM353.2 224L417.2 224L408.2 288L344.2 288z'

/** Dấu của app, rộng 34. */
function mark(c: Ctx, x: number, y: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(34 / 324, 34 / 324)
  c.translate(-94, -108)
  c.fillStyle = color
  c.fill(new Path2D(MARK))
  c.restore()
}

const LEFT = 36
const RIGHT = 504

interface Scene {
  c: Ctx
  p: Palette
  show: (t: Toggle) => boolean
}

// ---------------- bảng điểm ----------------

const LIST_TOP = 519
const LIST_ROOM = 270
/** Nhiều hơn thì dòng mỏng quá khó đọc, phần còn lại gộp một dòng. */
const LIST_ROWS = 7

function drawScore({ c, p, show }: Scene, act: ShareSession | ShareRun) {
  const run = act.kind === 'run'
  c.fillStyle = p.ink
  if (show('date')) put(c, longDate(act.date), LEFT, 151, VN(20))
  mark(c, RIGHT - 34, 128, p.ink)
  const title = run ? 'Run' : act.title
  put(c, title, LEFT, 213, VN(fit(c, title, (s) => VN(s, 800), 46, 468, -0.03), 800), { track: -0.03 })

  const value = run ? act.km : en(act.total)
  put(c, value, LEFT - 8, 431, BC(fit(c, value, BC, 260, 480, -0.02)), { track: -0.02 })
  const unit = run ? 'km' : act.unit
  const w = put(c, unit, LEFT, 494, BC(52))
  const note = run
    ? `${act.exact ? '' : 'about '}${plural(act.laps, 'lap')} of a 400 m track`
    : act.beat
      ? `${en(act.beat.diff)} ${act.unit} more than last time`
      : `${plural(act.sets, 'set')}, ${plural(act.items.length, 'exercise')}`
  if (show('note')) put(c, note, LEFT + w + 14, 494, VN(21), { max: 468 - w - 14 })
  if (!show('list')) return

  const rows: { name: string; sets: string; load: string }[] = run
    ? [
        ...(act.time ? [{ name: 'Time', sets: '', load: act.time }] : []),
        ...(act.pace ? [{ name: 'Pace', sets: '', load: act.pace }] : []),
        ...(act.climb ? [{ name: 'Elevation gain', sets: '', load: act.climb }] : []),
      ]
    : act.items.map((i) => ({ name: i.name, sets: plural(i.sets, 'set'), load: i.load }))
  const over = rows.length > LIST_ROWS ? rows.length - (LIST_ROWS - 1) : 0
  const shown = over ? rows.slice(0, LIST_ROWS - 1) : rows
  const h = Math.min(54, LIST_ROOM / (shown.length + (over ? 1 : 0) || 1))
  const k = h / 54
  const nameFont = VN(Math.max(17, 20 * k), 700)
  shown.forEach((r, i) => {
    const y = LIST_TOP + i * h
    c.fillRect(LEFT, y, 468, 2)
    const load = put(c, r.load, RIGHT, y + h / 2 + 14 * k, BC(38 * k), { align: 'right' })
    const sets = r.sets
      ? put(c, r.sets, RIGHT - load - 12, y + h / 2 + 14 * k, VN(Math.max(15, 16 * k), 500), {
          align: 'right',
        }) + 12
      : 0
    put(c, r.name, LEFT, y + h / 2 + 8, nameFont, { max: 468 - load - sets - 16 })
  })
  if (over) {
    const y = LIST_TOP + shown.length * h
    c.fillRect(LEFT, y, 468, 2)
    put(c, `+ ${plural(over, 'more exercise')}`, LEFT, y + h / 2 + 8, nameFont)
  }
}

// ---------------- đĩa tạ ----------------

const PLATE_X = 270
const PLATE_Y = 530

/** Chữ viết hoa chạy quanh đĩa; `bottom` thì chữ đứng thẳng ở nửa dưới. */
function arcText(c: Ctx, text: string, r: number, bottom: boolean, size: number) {
  const track = 5 / 30
  const fitted = fit(c, text, BC, size, r * 2.55, track)
  const font = BC(fitted)
  const total = widthOf(c, text, font, track)
  let along = -total / 2
  for (const ch of text) {
    const w = c.measureText(ch).width
    const a = (along + w / 2) / r
    c.save()
    c.translate(PLATE_X, PLATE_Y)
    c.rotate(bottom ? -a : a)
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    c.fillText(ch, 0, bottom ? r : -r)
    c.restore()
    along += w + track * fitted
  }
}

/** Cỡ chữ lớn nhất để góc ngoài của dòng chữ không chạm vành trong bán kính `r`. */
function plateSize(c: Ctx, text: string, r: number, near: number, max: number): number {
  const em = widthOf(c, text, BC(100)) / 200
  const cap = 0.72
  const a = em * em + cap * cap
  const b = 2 * near * cap
  return Math.min(max, (-b + Math.sqrt(b * b - 4 * a * (near * near - r * r))) / (2 * a))
}

function disc(c: Ctx, r: number, color: string, x = PLATE_X, y = PLATE_Y) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}

function drawPlate({ c, p, show }: Scene, s: ShareSession) {
  const top = s.top!
  const title = top.record ? 'New record' : 'Top set'
  c.fillStyle = p.ink
  put(c, title, LEFT, 180, VN(54, 800), { track: -0.035 })
  mark(c, RIGHT - 34, 142, p.ink)
  if (show('note')) put(c, top.note, LEFT, 222, VN(21))

  disc(c, 262, p.hot!)
  c.strokeStyle = 'rgba(0, 0, 0, 0.22)'
  c.lineWidth = 3
  c.beginPath()
  c.arc(PLATE_X, PLATE_Y, 255, 0, Math.PI * 2)
  c.stroke()
  disc(c, 212, 'rgba(0, 0, 0, 0.2)')
  disc(c, 206, p.hot!)

  c.fillStyle = p.hotInk!
  arcText(c, top.name.toUpperCase(), 223, false, 30)
  if (show('date')) arcText(c, shortDateEn(s.date).toUpperCase(), 244.5, true, 30)
  put(c, top.big, PLATE_X, PLATE_Y - 71, BC(plateSize(c, top.big, 199, 71, 164)), {
    align: 'center',
  })
  const small = plateSize(c, top.small, 199, 88, 104)
  put(c, top.small, PLATE_X, PLATE_Y + 88 + small * 0.72, BC(small), { align: 'center' })

  disc(c, 66, '#aeb5ba')
  disc(c, 62, '#dfe3e6')
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2
    disc(c, 5, '#7b8287', PLATE_X + 53 * Math.cos(a), PLATE_Y + 53 * Math.sin(a))
  }
  disc(c, 36, '#aeb5ba')
  disc(c, 29, '#15181a')
}

// ---------------- hoá đơn ----------------

const PAPER_W = 420
const PAPER_MAX = 668
const PAPER_MID = 458
/** Tới chừng này bài thì mỗi bài có thêm dòng chi tiết. */
const RECEIPT_ROOMY = 5
const RECEIPT_ROWS = 10

function drawReceipt({ c, show }: Scene, s: ShareSession) {
  const roomy = s.items.length <= RECEIPT_ROOMY
  const over = s.items.length > RECEIPT_ROWS ? s.items.length - (RECEIPT_ROWS - 1) : 0
  const items = over ? s.items.slice(0, RECEIPT_ROWS - 1) : s.items
  const rowH = roomy ? 54 : 28
  const listH = show('list') ? (items.length + (over ? 1 : 0)) * rowH + 24 : 0
  const beatH = show('note') && s.beat ? 44 : 0
  const h = Math.min(PAPER_MAX, 156 + listH + 50 + beatH + 148)

  c.save()
  c.translate(PLATE_X, PAPER_MID)
  c.rotate((-1.6 * Math.PI) / 180)
  c.translate(-PAPER_W / 2, -h / 2)

  const teeth = 20
  const step = PAPER_W / teeth / 2
  c.beginPath()
  for (let i = 0; i <= teeth * 2; i++) c.lineTo(i * step, i % 2 ? 0 : 9)
  for (let i = teeth * 2; i >= 0; i--) c.lineTo(i * step, i % 2 ? h : h - 9)
  c.closePath()
  c.fillStyle = '#fffef9'
  c.fill()

  const ink = '#17150f'
  const l = 28
  const r = PAPER_W - 28
  const dash = (y: number) => {
    c.strokeStyle = ink
    c.lineWidth = 2
    c.setLineDash([6, 4])
    c.beginPath()
    c.moveTo(l, y)
    c.lineTo(r, y)
    c.stroke()
    c.setLineDash([])
  }
  c.fillStyle = ink
  put(c, 'Weight receipt', l, 64, MONO(31, 800), { track: -0.04 })
  mark(c, r - 34, 38, ink)
  c.fillStyle = ink
  const date = show('date') ? put(c, shortDateEn(s.date), r, 105, MONO(15), { align: 'right' }) : 0
  put(c, s.title, l, 105, MONO(15), { max: r - l - date - 12 })
  dash(128)

  let y = 156
  if (show('list')) {
    for (const i of items) {
      const value = put(c, en(i.value), r, y, MONO(17, 700), { align: 'right', color: ink })
      put(c, i.name, l, y, MONO(17, 700), { max: r - l - value - 12 })
      if (roomy) put(c, i.detail, l, y + 22, MONO(15), { color: '#55534c', max: r - l })
      y += rowH
    }
    if (over) {
      put(c, `+ ${plural(over, 'more exercise')}`, l, y, MONO(17, 700), { color: ink })
      y += rowH
    }
    y -= roomy ? 8 : 4
    dash(y)
    y += 32
  }
  c.fillStyle = ink
  put(c, 'Total', l, y + 8, MONO(29, 800), { track: -0.04 })
  put(c, `${en(s.total)} ${s.unit}`, r, y + 8, MONO(29, 800), { track: -0.04, align: 'right' })
  if (beatH) {
    put(c, 'Last time', l, y + 34, MONO(15))
    put(c, `${en(s.beat!.total)} ${s.unit}`, r, y + 34, MONO(15), { align: 'right' })
    put(c, 'Extra paid', l, y + 56, MONO(15))
    put(c, `+${en(s.beat!.diff)} ${s.unit}`, r, y + 56, MONO(15), { align: 'right' })
  }

  // Mỗi vạch một set, vạch càng rộng tạ càng nặng.
  const gap = Math.min(5, 180 / s.bars.length)
  const least = Math.max(...s.bars) * 0.12 || 1
  const widths = s.bars.map((b) => Math.max(b, least))
  const scale = (r - l - gap * (widths.length - 1)) / widths.reduce((a, b) => a + b, 0)
  let x = l
  for (const w of widths) {
    c.fillRect(x, h - 112, w * scale, 50)
    x += w * scale + gap
  }
  put(c, 'No refunds on lifted weight', PAPER_W / 2, h - 36, MONO(15), { align: 'center' })
  c.restore()
}

// ---------------- khối chữ ----------------

const BLOCK_ROOM = 548
const BLOCK_TALLEST = 250
const BLOCK_LEAST = 24

function drawBlocks({ c, p, show }: Scene, s: ShareSession) {
  const all = s.items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value)
  // Chiều cao đúng theo tỉ lệ; bài quá nhỏ để đọc được thì nói ở dòng dưới, không kéo cao lên.
  let blocks = all.slice(0, 8)
  const unitOf = (list: typeof all) =>
    Math.min(
      (BLOCK_ROOM + 8 * (5 - list.length)) / list.reduce((sum, i) => sum + i.value, 0),
      BLOCK_TALLEST / list[0].value,
    )
  while (blocks.length > 1 && blocks[blocks.length - 1].value * unitOf(blocks) < BLOCK_LEAST) {
    blocks = blocks.slice(0, -1)
  }
  const unit = unitOf(blocks)
  const tall = blocks.reduce((sum, i) => sum + i.value * unit + 8, -8)
  const left = 32
  const right = 508
  let y = 174 + Math.max(0, (BLOCK_ROOM + 32 - tall) / 2)

  c.fillStyle = p.ink
  const title = `${en(s.total)} ${s.unit}, ${s.title.toLowerCase()}`
  put(c, title, left, y - 24, VN(fit(c, title, (x) => VN(x, 800), 25, 426, -0.02), 800), {
    track: -0.02,
  })
  mark(c, right - 34, y - 48, p.ink)

  const names = blocks.map((b) => b.short.toUpperCase())
  blocks.forEach((b, i) => {
    // Hai bài rút gọn trùng tên thì dùng tên đầy đủ.
    const clash = names.indexOf(names[i]) !== names.lastIndexOf(names[i])
    const text = clash ? b.name.toUpperCase() : names[i]
    const h = b.value * unit
    c.font = TALL(200)
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    const m = c.measureText(text)
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
    const th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
    c.save()
    c.translate(left, y)
    c.scale((right - left) / w, h / th)
    c.fillStyle = p.ink
    c.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
    c.restore()
    y += h + 8
  })

  const missing = all.length - blocks.length
  const note = `Taller means more ${s.unit === 'kg' ? 'weight' : 'reps'}${
    missing ? `, ${missing} left out` : ''
  }`
  c.fillStyle = p.ink
  if (show('note')) put(c, note, left, y + 20, VN(17))
  if (show('date')) put(c, shortDateEn(s.date), right, y + 20, VN(17), { align: 'right' })
}

// ---------------- xe máy ----------------

const BIKE_BODY =
  'M9 15Q20 11 32 16L31 19Q20 17 10 19ZM6 21Q18 18 31 21Q33 27 38 27L40 14Q44 13 46 18L48 27Q47 32 40 32L24 33Q20 24 10 24L5 25Z'

function bike(c: Ctx, x: number, y: number, k: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.fillStyle = color
  c.strokeStyle = color
  c.lineCap = 'round'
  const line = (w: number, d: string) => {
    c.lineWidth = w
    c.stroke(new Path2D(d))
  }
  for (const cx of [12, 52]) {
    c.lineWidth = 4
    c.beginPath()
    c.arc(cx, 33, 6.5, 0, Math.PI * 2)
    c.stroke()
  }
  line(3.5, 'M43 9L51 31M37 7L45 8')
  line(2, 'M43 8L40 2')
  c.fill(new Path2D(BIKE_BODY))
  c.beginPath()
  c.arc(48, 12, 3, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

/** Số cột cho xe to nhất có thể trong khung. */
export function scooterGrid(count: number, width: number, height: number) {
  let best = { cols: 1, k: 0 }
  for (let cols = 1; cols <= count; cols++) {
    const k = Math.min(width / (cols * 71), height / (Math.ceil(count / cols) * 55), 2.2)
    if (k > best.k) best = { cols, k }
  }
  return best
}

function drawScooter({ c, p, show }: Scene, s: ShareSession) {
  const count = scooters(s)
  c.fillStyle = p.ink
  put(c, 'In one workout', LEFT, 155, VN(27, 700), { track: -0.02 })
  put(c, 'I lifted', LEFT, 189, VN(27, 700), { track: -0.02 })
  mark(c, RIGHT - 34, 128, p.ink)
  const w = put(c, en(count), LEFT - 6, 383, BC(224), { track: -0.02 })
  put(c, 'motor', LEFT + w + 10, 326, VN(44, 800), { track: -0.03 })
  put(c, count === 1 ? 'scooter' : 'scooters', LEFT + w + 10, 374, VN(44, 800), { track: -0.03 })

  const { cols, k } = scooterGrid(count, 474, 300)
  for (let i = 0; i < count; i++) {
    bike(c, LEFT + (i % cols) * 71 * k - 3 * k, 412 + Math.floor(i / cols) * 55 * k, k, p.ink)
  }
  const y = 412 + Math.ceil(count / cols) * 55 * k + 22
  c.fillStyle = p.ink
  const date = show('date')
    ? put(c, shortDateEn(s.date), RIGHT, y, VN(17), { align: 'right' }) + 16
    : 0
  if (show('note')) {
    put(c, `${en(s.total)} kg at ${KG_PER_SCOOTER} kg each`, LEFT, y, VN(17), { max: 468 - date })
  }
}

// ---------------- nhãn dán trên ảnh ----------------

function drawPhoto({ c, p, show }: Scene, act: ShareSession | ShareRun) {
  const run = act.kind === 'run'
  const title = run ? 'Run' : act.title
  const value = run ? act.km : en(act.total)
  const unit = run ? 'km' : act.unit
  const pace = run ? [act.time, act.pace].filter(Boolean).join(', ') : ''
  const note = run
    ? pace || plural(act.laps, 'track lap')
    : act.beat
      ? `${plural(act.sets, 'set')}, ${en(act.beat.diff)} ${act.unit} more than last time`
      : `${plural(act.sets, 'set')}, ${plural(act.items.length, 'exercise')}`

  /** Một miếng băng nghiêng nhẹ quanh tâm của nó. */
  const tape = (x: number, y: number, w: number, h: number, bg: string, draw: () => void) => {
    c.save()
    c.translate(x + w / 2, y + h / 2)
    c.rotate((-3 * Math.PI) / 180)
    c.translate(-w / 2, -h / 2)
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    draw()
    c.restore()
  }
  const titleFont = VN(fit(c, title, (s) => VN(s, 800), 32, 400, -0.03), 800)
  const titleW = widthOf(c, title, titleFont, -0.03)
  const big = fit(c, value, BC, 158, 340, -0.02)
  const valueW = widthOf(c, value, BC(big), -0.02)
  const unitW = widthOf(c, unit, BC(54))
  const noteFont = VN(fit(c, note, (s) => VN(s, 700), 22, 420), 700)
  const noteW = widthOf(c, note, noteFont)

  tape(30, 520, titleW + 36, 58, WHITE, () =>
    put(c, title, 18, 41, titleFont, { track: -0.03, color: INK }),
  )
  // Chừa dưới chân chữ cho đuôi dấu phẩy.
  tape(42, 575, valueW + unitW + 50, 160, p.hot!, () => {
    put(c, value, 20, 72 + big * 0.35, BC(big), { track: -0.02, color: INK })
    put(c, unit, valueW + 30, 72 + big * 0.35, BC(54))
  })
  if (show('note')) {
    tape(72, 732, noteW + 36, 50, INK, () => put(c, note, 18, 33, noteFont, { color: WHITE }))
  }
  if (show('date')) {
    const text = shortDateEn(act.date)
    const w = widthOf(c, text, VN(17, 700)) + 24
    tape(30 + titleW + 46, 510, w, 38, INK, () =>
      put(c, text, 12, 25, VN(17, 700), { color: WHITE }),
    )
  }
}

// ---------------- đường chạy ----------------

/** Quá số này thì các đường dính vào nhau. */
const MAX_LINES = 30

function drawTrack({ c, p, show }: Scene, run: ShareRun) {
  const lines = Math.min(run.laps, MAX_LINES)
  const gap = Math.min(10, 150 / Math.max(1, lines - 1))
  c.strokeStyle = p.ink
  c.lineWidth = Math.min(2.5, gap * 0.45)
  for (let i = 0; i < lines; i++) {
    const inset = 150 - i * gap
    const x = -22 + inset
    const y = 26 + inset
    const w = 584 - 2 * inset
    const h = 874 - 2 * inset
    const r = w / 2
    c.beginPath()
    c.arc(x + r, y + r, r, Math.PI, 0)
    c.arc(x + r, y + h - r, r, 0, Math.PI)
    c.closePath()
    c.stroke()
  }

  const stats = show('note') ? [run.time, run.pace].filter((t): t is string => Boolean(t)) : []
  const date = show('date')
  const tall = 31 + 20 + 148 + 84 + (stats.length ? 20 + stats.length * 39 : 0) + (date ? 32 : 0)
  let y = 463 - tall / 2
  mark(c, 253, y, p.ink)
  y += 51
  c.fillStyle = p.ink
  put(c, run.km, 270, y + 142, BC(fit(c, run.km, BC, 196, 232, -0.02)), {
    align: 'center',
    track: -0.02,
  })
  y += 148 + 42
  const laps = `km, ${run.exact ? '' : 'about '}${plural(run.laps, 'lap')}`
  put(c, laps, 270, y, VN(25, 800), { align: 'center', track: -0.02 })
  put(c, 'of a 400 m track', 270, y + 31, VN(25, 800), { align: 'center', track: -0.02 })
  y += 31 + 11
  if (stats.length) y += 20
  for (const t of stats) {
    y += 39
    put(c, t, 270, y - 10, BC(34), { align: 'center' })
  }
  if (date) put(c, shortDateEn(run.date), 270, y + 20, VN(17), { align: 'center' })
}

// ---------------- một tháng ----------------

const ACT_EN: [Act, string][] = [
  ['gym', 'Gym'],
  ['run', 'Run'],
  ['calisthenic', 'Calisthenics'],
  ['walk', 'Walk'],
]

/** Mỗi loại một hình lẫn một màu. Ngày tập nhiều loại thì ô chia theo màu. Khung 54 × 54. */
function actShape(c: Ctx, acts: Act[], colors: Record<Act, string>, x: number, y: number, k: number) {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.beginPath()
  if (acts.length === 2) {
    c.fillStyle = colors[acts[0]]
    c.fill(new Path2D('M1 1L53 53L1 53Z'))
    c.fillStyle = colors[acts[1]]
    c.fill(new Path2D('M1 1L53 1L53 53Z'))
  } else if (acts.length > 2) {
    acts.forEach((a, i) => {
      c.fillStyle = colors[a]
      c.fillRect(1 + (i * 52) / acts.length, 1, 52 / acts.length, 52)
    })
  } else {
    const [act] = acts
    c.fillStyle = colors[act]
    if (act === 'gym') c.fillRect(3, 3, 48, 48)
    else if (act === 'run') {
      c.arc(27, 27, 25, 0, Math.PI * 2)
      c.fill()
    } else if (act === 'calisthenic') c.fill(new Path2D('M27 3L52 50L2 50Z'))
    else c.fillRect(3, 20, 48, 14)
  }
  c.restore()
}

function drawMonth({ c, p, show }: Scene, m: ShareMonth) {
  c.fillStyle = p.ink
  put(c, m.name, LEFT, 151, WIDE(25, 500))
  mark(c, RIGHT - 34, 126, p.ink)
  const title = `${plural(m.trained, 'day')} trained`
  const size = fit(c, title, WIDE, 59, 468, -0.045)
  put(c, title, LEFT, 180 + size * 0.72, WIDE(size), { track: -0.045 })

  const top = 206 + size * 0.72
  const rows = Math.ceil((m.offset + m.days.length) / 7)
  m.days.forEach((acts, i) => {
    if (!acts) return
    const at = m.offset + i
    const x = LEFT + (at % 7) * 68.33
    const y = top + Math.floor(at / 7) * 69
    if (acts.length > 0) {
      actShape(c, acts, p.acts!, x, y, 58 / 54)
    } else {
      c.globalAlpha = 0.38
      disc(c, 5.4, p.ink, x + 29, y + 29)
      c.globalAlpha = 1
    }
  })

  let y = top + rows * 69 + 27
  let x = LEFT
  for (const [act, label] of ACT_EN) {
    if (!m.days.some((d) => d?.includes(act))) continue
    actShape(c, [act], p.acts!, x, y - 16, 20 / 54)
    x += 28
    x += put(c, label, x, y, VN(18), { color: p.ink }) + 22
  }
  if (!show('note')) return
  y += 55
  const kg = m.kg > 0 ? `${en(m.kg)} kg` : ''
  const km = m.km > 0 ? `${en(m.km, 1)} km` : ''
  const both = fit(c, `${kg}${km}`, WIDE, 36, kg && km ? 440 : 468, -0.03)
  c.fillStyle = p.ink
  const kgW = kg ? put(c, kg, LEFT, y, WIDE(both), { track: -0.03 }) : 0
  if (km) put(c, km, kgW ? RIGHT : LEFT, y, WIDE(both), { track: -0.03, align: kgW ? 'right' : 'left' })
}

// ---------------- vẽ cả thẻ ----------------

export const cardSize = (format: Format) => ({ w: 540, h: format === 'post' ? 675 : 960 })

/** Nền trong suốt: chỉ còn chữ và hình, để dán lên ảnh ở Story. */
export const isClear = (o: Pick<DrawOptions, 'card' | 'palette' | 'photo'>) =>
  o.palette === 'clear' || (o.card === 'photo' && !o.photo)

/** Vẽ thẻ vào `canvas`, rộng đúng `width` điểm ảnh. */
export function drawCard(canvas: HTMLCanvasElement, o: DrawOptions, width: number) {
  const card = CARDS.find((x) => x.id === o.card)!
  const { w, h } = cardSize(o.format)
  const c = canvas.getContext('2d')!
  const k = width / w
  // Đặt lại kích thước cũng là xoá sạch canvas.
  canvas.width = width
  canvas.height = Math.round(h * k)
  c.setTransform(k, 0, 0, k, 0, 0)

  const clear = o.palette === 'clear'
  const base = card.palettes[o.palette === 'clear' ? 0 : o.palette]
  const p = clear && o.card !== 'photo' ? { ...base, ink: WHITE } : base
  if (!isClear(o)) {
    c.fillStyle = p.bg
    c.fillRect(0, 0, w, h)
  }
  if (o.card === 'photo' && o.photo && !clear) {
    const { image, x, y } = o.photo
    const s = Math.max(w / image.width, h / image.height)
    c.drawImage(
      image,
      (w - image.width * s) * x,
      (h - image.height * s) * y,
      image.width * s,
      image.height * s,
    )
  }

  if (o.format === 'post') {
    const s = card.bleed ? 1 : 0.9
    const mid = o.card === 'photo' ? 490 : 462
    c.translate((w - 540 * s) / 2, h / 2 - mid * s)
    c.scale(s, s)
  }
  const scene: Scene = { c, p, show: (t) => !o.off[t] }
  const { session, run, months } = o.data
  const act = (o.preferRun ? (run ?? session) : (session ?? run))!
  if (o.card === 'score') drawScore(scene, act)
  else if (o.card === 'photo') drawPhoto(scene, act)
  else if (o.card === 'plate') drawPlate(scene, session!)
  else if (o.card === 'receipt') drawReceipt(scene, session!)
  else if (o.card === 'blocks') drawBlocks(scene, session!)
  else if (o.card === 'scooter') drawScooter(scene, session!)
  else if (o.card === 'track') drawTrack(scene, run!)
  else drawMonth(scene, months[o.month] ?? months[0])
}
