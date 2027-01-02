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

/** Một bài còn bản nháp trong buổi. */
export interface OpenDraft {
  ex: Exercise
  draft: LiftDraft
  /** số set đã tick */
  done: number
  /**
   * Set điền đủ mà chưa tick. Không chắc là đã tập: mở bài ra app điền sẵn số lần
   * trước, bấm ± một cái là cả loạt set điền sẵn đó vào nháp.
   */
  pending: LiftSet[]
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
    return {
      ex,
      draft,
      done: doneSets(draft.rows, body).length,
      pending: pendingIndexes(draft.rows, body).map((i) => rowToSet(draft.rows[i])),
    }
  })
}

/** Tick hết các set đã điền đủ. */
export function tickPending(rows: DraftRow[], bodyweight: boolean): DraftRow[] {
  const pending = new Set(pendingIndexes(rows, bodyweight))
  return rows.map((r, i) => (pending.has(i) ? { ...r, done: true } : r))
}

/**
 * Sửa ô kg hoặc rep của set `i`, rồi chép con số xuống các set ngay bên dưới —
 * set sau thường giữ nguyên mức tạ, sửa set 1 là xong cả buổi. Dừng ở set đầu
 * tiên đã tick hoặc đã được sửa tay ô đó: set ấy là số thật / số người dùng
 * cố ý đặt, và các set dưới nó đi theo nó chứ không theo set `i` nữa.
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
    next[j] = { ...next[j], [field]: value }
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
 * 3. set của lần tập trước (chưa tick) — nhìn là biết mục tiêu;
 * 4. ba dòng trống cho bài mới tinh.
 */
export function initialRows(
  logged: LiftSet[],
  planned: LiftSet[],
  last: LiftSet[],
): DraftRow[] {
  if (logged.length > 0 || planned.length > 0) {
    const count = Math.max(logged.length, planned.length)
    return Array.from({ length: count }, (_, i) =>
      i < logged.length ? rowFromSet(logged[i], true) : rowFromSet(planned[i], false),
    )
  }
  if (last.length > 0) return last.map((s) => rowFromSet(s, false))
  return [BLANK_ROW, BLANK_ROW, BLANK_ROW]
}
