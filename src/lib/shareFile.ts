/** Chia sẻ được tệp ảnh qua bảng chia sẻ của máy không. */
export function canShareFiles(): boolean {
  try {
    const probe = new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })
    return typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [probe] }))
  } catch {
    return false
  }
}

/** iPhone và iPad; iPad mới tự nhận là máy Mac nhưng có cảm ứng. */
export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

export type ShareResult = 'shared' | 'closed' | 'retry' | 'failed'

/**
 * Gọi ngay trong cú chạm: Safari chỉ cho mở bảng chia sẻ khi vừa có chạm, nên ảnh phải
 * dựng xong từ trước. WebKit có lỗi không bao giờ trả lời sau khi bấm "Lưu hình ảnh"
 * (bug 238713), nên đừng khoá nút trong lúc chờ kết quả này.
 */
export async function shareFile(file: File): Promise<ShareResult> {
  try {
    await navigator.share({ files: [file] })
    return 'shared'
  } catch (err) {
    const name = (err as DOMException)?.name
    if (name === 'AbortError') return 'closed'
    return name === 'NotAllowedError' ? 'retry' : 'failed'
  }
}

export function saveFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  // Thu hồi ngay thì Safari chưa kịp tải xong.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function canvasFile(canvas: HTMLCanvasElement, name: string, jpeg: boolean): Promise<File> {
  const type = jpeg ? 'image/jpeg' : 'image/png'
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], `${name}.${jpeg ? 'jpg' : 'png'}`, { type }))
          : reject(new Error('Không dựng được ảnh')),
      type,
      0.92,
    ),
  )
}

/** Ảnh điện thoại 12–48 MP: thu về cỡ vừa đủ cho 1080 × 1920 để vẽ lại nhanh khi kéo. */
const PHOTO_SHORT = 1400

export async function readPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, PHOTO_SHORT / Math.min(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k)
    canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}
