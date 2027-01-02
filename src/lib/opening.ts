/**
 * Chuyển động lúc mở màn: số quay như bảng điểm cơ, thước đo chạy từ 0 lên. Phần ở đây chỉ
 * tính chữ nào quay và quay qua những số nào; phần vẽ nằm ở components/Opening.tsx.
 */

/**
 * Tách con số sẽ quay ở đầu chuỗi khỏi phần đứng yên. Số set và số rep không bao giờ quay:
 * "52,5 × 6" chỉ quay 52,5, còn "16 rep" và "18 set" đứng yên cả.
 */
export function splitRoll(text: string): [roll: string, rest: string] {
  const num = /^\+?\d[\d.,:]*k?/.exec(text)?.[0] ?? ''
  const rest = text.slice(num.length)
  // toàn số 0 thì không có gì để quay tới
  if (!/[1-9]/.test(num) || /^\s*(set|rep)(?!\p{L})/u.test(rest)) return ['', text]
  return [num, rest]
}

export interface RollChar {
  char: string
  /** các số chạy qua trước khi dừng ở `char`, mỗi số một dòng; rỗng = đứng yên */
  strip: string[]
}

/** Chữ số đầu chạy từ 0 lên, các chữ số sau quay thêm một vòng rồi mới dừng. */
export function rollChars(num: string): RollChar[] {
  let first = true
  return [...num].map((char) => {
    if (!/\d/.test(char)) return { char, strip: [] }
    const up = Array.from({ length: Number(char) }, (_, i) => String(i))
    const strip = first ? up : [...'0123456789', ...up]
    first = false
    return { char, strip }
  })
}

/** Con số ở một chặng của đường đi từ 0 tới `text`, giữ đúng cách viết: "6:27", "9,1k", "5.625". */
export function countAt(text: string, share: number): string {
  const [num, rest] = splitRoll(text)
  if (!num || share >= 1) return text
  const plus = num.startsWith('+') ? '+' : ''
  const k = num.endsWith('k') ? 'k' : ''
  const body = num.slice(plus.length, num.length - k.length)
  if (body.includes(':')) {
    const parts = body.split(':')
    let left = Math.round(parts.reduce((sum, p) => sum * 60 + Number(p), 0) * share)
    const out: string[] = []
    for (let i = parts.length - 1; i > 0; i--) {
      out.unshift(String(left % 60).padStart(2, '0'))
      left = Math.floor(left / 60)
    }
    return [left, ...out].join(':') + rest
  }
  const digits = body.split(',')[1]?.length ?? 0
  const value = Number(body.replace(/\./g, '').replace(',', '.')) * share
  const shown = value.toLocaleString('vi-VN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return plus + shown + k + rest
}
