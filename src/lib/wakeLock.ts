import { useEffect } from 'react'

/** Không chạm gì lâu hơn chừng này thì thôi giữ sáng, quên đóng trang khỏi cạn pin. */
const IDLE_MS = 12 * 60_000

interface Sentinel {
  released?: boolean
  release: () => Promise<void>
}

/**
 * Giữ màn hình sáng khi `on`. Web không báo được khi màn hình đã khoá, nhất là trên
 * iPhone — nên suốt buổi tập màn phải sáng thì mới thấy và nghe được hết giờ nghỉ.
 * Trình duyệt không hỗ trợ thì thôi, không báo lỗi.
 */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    const wl = (navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<Sentinel> }
    }).wakeLock
    if (!on || !wl) return
    let sentinel: Sentinel | null = null
    let asking = false
    let alive = true
    let idle = 0

    const release = () => {
      void sentinel?.release().catch(() => {})
      sentinel = null
    }
    const acquire = () => {
      clearTimeout(idle)
      idle = window.setTimeout(release, IDLE_MS)
      // Khoá màn hình hay chuyển app là hệ thống tự thu lại, `released` cho biết điều đó.
      if (asking || document.visibilityState !== 'visible') return
      if (sentinel && !sentinel.released) return
      asking = true
      wl.request('screen')
        .then((s) => {
          if (alive) sentinel = s
          else void s.release().catch(() => {})
        })
        .catch(() => {})
        .finally(() => {
          asking = false
        })
    }

    acquire()
    document.addEventListener('visibilitychange', acquire)
    document.addEventListener('pointerdown', acquire)
    return () => {
      alive = false
      clearTimeout(idle)
      document.removeEventListener('visibilitychange', acquire)
      document.removeEventListener('pointerdown', acquire)
      release()
    }
  }, [on])
}
