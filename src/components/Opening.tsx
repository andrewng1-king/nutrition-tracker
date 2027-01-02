import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { countAt, rollChars, splitRoll } from '../lib/opening'

/*
 * Chuyển động lúc mở màn. Chạy bằng element.animate chứ không bằng CSS, và chạy cả khi máy
 * bật Giảm chuyển động: người dùng muốn số và thước đo chuyển động mỗi lần mở. Chạy xong là
 * trả lại chữ thường; số đổi sau đó (đang nhập set, kéo mục tiêu) thì đổi ngay, không quay lại.
 */

const EASE = 'cubic-bezier(0.165, 0.84, 0.44, 1)'
const OPEN_MS = 900

/** Hàng nằm quá sâu bên dưới: cuộn tới nơi thì cũng đã quay xong, khỏi tốn sức. */
const farBelow = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 2

/**
 * Font kéo vài cặp ký tự sát vào nhau ("7." chẳng hạn), cắt rời từng chữ số thì mất khoảng
 * kéo đó. Đo chữ liền rồi bù bằng lề, kẻo lúc quay xong đơn vị bên cạnh giật đi vài px.
 */
function keepKerning(el: HTMLElement, num: string) {
  const chars = [...el.children] as HTMLElement[]
  const plain = document.createElement('span')
  plain.className = 'roll-plain'
  plain.textContent = num
  el.append(plain)
  const range = document.createRange()
  // Đo mép phải của từng ký tự tính từ đầu số: Safari làm tròn từng lần đo, cộng dồn bề ngang
  // từng ký tự thì lệch tới 5px. Mép cuối lấy theo cả khối, không bị làm tròn.
  const edges = chars.map((_, i) => {
    if (i === chars.length - 1) return plain.getBoundingClientRect().width
    range.setStart(plain.firstChild!, 0)
    range.setEnd(plain.firstChild!, i + 1)
    return range.getBoundingClientRect().width
  })
  const gaps = chars.map(
    (c, i) => edges[i] - (edges[i - 1] ?? 0) - c.getBoundingClientRect().width,
  )
  plain.remove()
  chars.forEach((c, i) => {
    if (Math.abs(gaps[i]) > 0.05) c.style.marginRight = `${gaps[i]}px`
  })
}

/** Con số quay từng chữ số rồi dừng, số cuối dừng sau cùng. Số set, số rep luôn đứng yên. */
export function Roll({ children: text, still = false }: { children: string; still?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  // Giữ con số lúc mở cho tới khi quay xong, kẻo đồng hồ bài hát nhảy giữa chừng.
  const [rolling, setRolling] = useState<string | null>(() =>
    !still && splitRoll(text)[0] && 'animate' in Element.prototype ? text : null,
  )

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (farBelow(el)) {
      setRolling(null)
      return
    }
    keepKerning(el, el.textContent ?? '')
    const runs = [...el.querySelectorAll<HTMLElement>('.roll-strip')].map((strip, i) =>
      strip.animate(
        [{ transform: `translateY(${Number(strip.dataset.turns) * 100}%)` }, { transform: 'none' }],
        { duration: 750 + i * 130, easing: EASE },
      ),
    )
    const last = runs[runs.length - 1]
    if (last) last.onfinish = () => setRolling(null)
    return () => runs.forEach((r) => r.cancel())
  }, [])

  if (rolling === null) return <>{text}</>
  const [num, rest] = splitRoll(rolling)
  return (
    <>
      <span className="roll" ref={ref}>
        {rollChars(num).map(({ char, strip }, i) =>
          strip.length > 0 ? (
            <span key={i} className="roll-digit">
              <span
                className="roll-strip"
                data-strip={strip.join('\n')}
                data-turns={strip.length}
              >
                {char}
              </span>
            </span>
          ) : (
            <span key={i}>{char}</span>
          ),
        )}
      </span>
      {rest}
    </>
  )
}

/** Con số trong SVG không cắt thành từng chữ số được, nên đếm từ 0 lên. */
export function CountUp({ children: text }: { children: string }) {
  const [share, setShare] = useState(0)
  useEffect(() => {
    let start: number | null = null
    let id = requestAnimationFrame(function step(t) {
      start ??= t
      const done = Math.min(1, (t - start) / OPEN_MS)
      setShare(1 - (1 - done) ** 4)
      if (done < 1) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  return <>{countAt(text, share)}</>
}

/** Kiểu chạy của từng loại thước đo, từ rỗng tới chỗ nó đang đứng. */
const GAUGES = {
  /** cột mọc từ dưới lên, con số trên đầu cột đi theo */
  rise: [{ height: '0px', offset: 0 }],
  /** thanh ngang dài ra từ bên trái */
  stretch: [{ width: '0px', minWidth: '0px', offset: 0 }],
  /** thanh tiến độ vẽ bằng scaleX */
  scale: [{ transform: 'scaleX(0)', offset: 0 }],
  /** đường xu hướng vẽ dần từ trái sang; lề âm để chữ ở mép không bị xén */
  draw: [{ clipPath: 'inset(-16px 100% -16px -16px)' }, { clipPath: 'inset(-16px -16px -16px -16px)' }],
  /** ô lịch đầy màu từ dưới lên, ngày trong ô lúc nào cũng đọc được */
  fill: [
    { backgroundSize: '100% 0%', color: 'var(--quiet)' },
    { color: 'var(--quiet)', offset: 0.3 },
    { backgroundSize: '100% 100%', color: 'var(--tone-ink)' },
  ],
} satisfies Record<string, Keyframe[]>

/**
 * Gắn ref vào khung bao; mọi phần tử khớp `targets` bên trong chạy lên lúc mở, và chạy lại
 * khi `replay` đổi. `stagger`: các phần tử cùng hàng bảy ô lần lượt trễ chừng này mili giây.
 */
export function useOpening<T extends Element>(
  kind: keyof typeof GAUGES,
  targets: string,
  { replay, stagger = 0 }: { replay?: unknown; stagger?: number } = {},
) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    if (!ref.current || !('animate' in Element.prototype)) return
    const runs = [...ref.current.querySelectorAll(targets)].map((el) => {
      const column = stagger ? [...el.parentElement!.children].indexOf(el) % 7 : 0
      return el.animate(GAUGES[kind], {
        duration: stagger ? OPEN_MS / 2 : OPEN_MS,
        delay: column * stagger,
        easing: EASE,
        fill: 'backwards',
      })
    })
    return () => runs.forEach((r) => r.cancel())
  }, [kind, targets, stagger, replay])
  return ref
}
