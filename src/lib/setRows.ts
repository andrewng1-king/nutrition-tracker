import type { DraftDrop, DraftMap, DraftRow, LiftDraft } from './draft'
import { isBodyweight, parseKg } from './lift'
import type { Exercise, LiftMode, LiftSet } from './types'

/** Điền lại ô nhập theo kiểu số Việt Nam — parseKg đọc lại được cả , và . */
export const kgInput = (kg: number) => String(kg).replace('.', ',')

export const BLANK_ROW: DraftRow = { kg: '', reps: '', done: false, drops: [] }

/** Set mục tiêu 0×0 (bài chưa tập bao giờ trong buổi mẫu) mở ra thành ô trống. */
export function rowFromSet(s: LiftSet, done: boolean): DraftRow {
  const empty = s.kg === 0 && s.reps === 0
  return {
    kg: empty ? '' : kgInput(s.kg),
    reps: s.reps > 0 ? String(s.reps) : '',
    done,
    drops: (s.drops ?? []).map((d) => ({ kg: kgInput(d.kg), reps: String(d.reps) })),
  }
}

export function rowToSet(r: DraftRow): LiftSet {
  const drops = r.drops
    .map((d: DraftDrop) => ({ reps: Math.round(parseKg(d.reps)), kg: parseKg(d.kg) }))
    .filter((d) => d.reps > 0)
  const set: LiftSet = { reps: Math.round(parseKg(r.reps)), kg: parseKg(r.kg) }
  return drops.length > 0 ? { ...set, drops } : set
}

/** Bài thể trọng hợp lệ với kg = 0 (tay không); bài có tạ thì phải có mức tạ. */
export function isValidSet(s: LiftSet, bodyweight: boolean): boolean {
  return s.reps > 0 && (bodyweight || s.kg > 0)
}

/** Những set đang nằm trong log: dòng đã tick và điền hợp lệ. */
export function doneSets(rows: DraftRow[], bodyweight: boolean): LiftSet[] {
  return rows
    .filter((r) => r.done)
    .map(rowToSet)
    .filter((s) => isValidSet(s, bodyweight))
}

/** Chỉ số các dòng chưa tick nhưng đã điền đủ để lưu. */
export function pendingIndexes(rows: DraftRow[], bodyweight: boolean): number[] {
  return rows.flatMap((r, i) => (!r.done && isValidSet(rowToSet(r), bodyweight) ? [i] : []))
}

/**
 * Set người dùng thật sự đụng tới: tự thêm, tự gõ hay bấm ±. Số app điền sẵn từ lần
 * trước, và số chép theo set bên trên, không nói lên là đã tập.
 */
const isMine = (r: DraftRow) => Boolean(r.mine || r.kgSet || r.repsSet)

/** Một bài còn bản nháp trong buổi. */
export interface OpenDraft {
  ex: Exercise
  draft: LiftDraft
  /** số set đã tick */
  done: number
  /** set tự nhập mà chưa tick — phải hỏi lại lúc hoàn thành */
  pending: LiftSet[]
  /** nguyên bản nháp, với các set `pending` đã tick */
  kept: DraftRow[]
}

/** Các bài còn nháp trong buổi, bài mở trước đứng trước. */
export function openDrafts(
  drafts: DraftMap,
  date: string,
  mode: LiftMode,
  exById: Map<string, Exercise>,
): OpenDraft[] {
  return Object.values(drafts).flatMap((draft) => {
    const ex = exById.get(draft.exerciseId)
    if (!ex || draft.date !== date || ex.mode !== mode) return []
    const body = isBodyweight(ex)
    const pending = pendingIndexes(draft.rows, body).filter((i) => isMine(draft.rows[i]))
    return {
      ex,
      draft,
      done: doneSets(draft.rows, body).length,
      pending: pending.map((i) => rowToSet(draft.rows[i])),
      kept: tickRows(draft.rows, pending),
    }
  })
}

/** Tick các dòng ở vị trí `indexes`. */
export function tickRows(rows: DraftRow[], indexes: number[]): DraftRow[] {
  const pick = new Set(indexes)
  return rows.map((r, i) => (pick.has(i) ? { ...r, done: true } : r))
}

/**
 * Sửa ô kg hoặc rep của set `i`, rồi chép con số xuống các set ngay bên dưới —
 * set sau thường giữ nguyên mức tạ, sửa set 1 là xong cả buổi. Dừng ở set đầu
 * tiên đã tick hoặc đã được sửa tay ô đó: set ấy là số thật / số người dùng
 * cố ý đặt, và các set dưới nó đi theo nó chứ không theo set `i` nữa.
 *
 * Chép vào ô đang trống (bài chưa tập bao giờ) thì set đó cũng là số người dùng nhập,
 * không phải số app điền sẵn.
 */
export function editRowField(
  rows: DraftRow[],
  i: number,
  field: 'kg' | 'reps',
  value: string,
): DraftRow[] {
  const flag = field === 'kg' ? 'kgSet' : 'repsSet'
  const next = [...rows]
  next[i] = { ...next[i], [field]: value, [flag]: true }
  for (let j = i + 1; j < next.length; j++) {
    if (next[j].done || next[j][flag]) break
    const blank = next[j][field].trim() === ''
    next[j] = { ...next[j], [field]: value, ...(blank && { mine: true }) }
  }
  return next
}

/**
 * Set đang mở thẻ lớn. `pick`: `null` = tự theo set đầu tiên chưa tick (tick
 * xong là thẻ nhảy sang set kế), `-1` = gập hết, số = set người dùng chạm vào.
 * Trả −1 khi không có set nào mở.
 */
export function focusIndex(rows: DraftRow[], pick: number | null): number {
  if (pick === null) return rows.findIndex((r) => !r.done)
  return pick >= 0 && pick < rows.length ? pick : -1
}

/**
 * Kéo set `from` tới vị trí `to`, các set ở giữa dồn lại. Dòng đi nguyên cả cờ
 * tick và cờ đã sửa tay — đổi chỗ không biến số thật thành số chép theo.
 */
export function moveRow<T>(rows: T[], from: number, to: number): T[] {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < rows.length
  if (from === to || !inRange(from) || !inRange(to)) return rows
  const next = [...rows]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row)
  return next
}

/**
 * Dòng mở ra lúc vào bảng nhập set, theo thứ tự ưu tiên:
 * 1. set đã log hôm đó (đã tick), nối thêm phần kế hoạch chưa làm;
 * 2. kế hoạch của ngày (chưa tick);
 * 3. mục tiêu tính từ lần tập trước (chưa tick);
 * 4. ba dòng trống cho bài mới tinh.
 */
export function initialRows(
  logged: LiftSet[],
  planned: LiftSet[],
  target: LiftSet[],
): DraftRow[] {
  if (logged.length > 0 || planned.length > 0) {
    const count = Math.max(logged.length, planned.length)
    return Array.from({ length: count }, (_, i) =>
      i < logged.length ? rowFromSet(logged[i], true) : rowFromSet(planned[i], false),
    )
  }
  if (target.length > 0) return target.map((s) => rowFromSet(s, false))
  return [BLANK_ROW, BLANK_ROW, BLANK_ROW]
}
