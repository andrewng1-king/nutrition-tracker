/**
 * Ghi xuống localStorage mà không im lặng khi hỏng: bộ nhớ đầy thì app vẫn chạy trên
 * RAM, trông như đã lưu, tắt đi là mất. Lỗi được giữ lại để hiện cho người dùng, kèm
 * bản mới nhất của từng khoá để thử ghi lại.
 */
export type StorageProblem = 'read' | 'write' | null

const pending = new Map<string, string>()
let unreadable = false
let problem: StorageProblem = null
const listeners = new Set<() => void>()

function refresh() {
  const next: StorageProblem = unreadable ? 'read' : pending.size > 0 ? 'write' : null
  if (next === problem) return
  problem = next
  listeners.forEach((l) => l())
}

/** Trả về false khi không ghi được. `retry` = giữ lại để thử ghi lần nữa. */
export function persist(key: string, value: string, retry = true): boolean {
  try {
    localStorage.setItem(key, value)
    pending.delete(key)
    refresh()
    return true
  } catch {
    if (retry) {
      pending.set(key, value)
      refresh()
    }
    return false
  }
}

export function retryWrites() {
  for (const [key, value] of [...pending]) persist(key, value)
}

/** Bản mới nhất của khoá này chưa nằm trên đĩa. */
export const hasPendingWrite = (key: string) => pending.has(key)

/** Dữ liệu chính trên máy đọc không ra. Còn cờ này thì không ai được ghi đè bản gốc. */
export function setUnreadable(on: boolean) {
  unreadable = on
  refresh()
}

export const isUnreadable = () => unreadable

export const problemStore = {
  get: () => problem,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}
