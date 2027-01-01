import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useOverlay } from '../lib/hooks'
import { IconChevron } from './icons'
import type { Tone } from './Scoreboard'
import { StorageNotice } from './StorageNotice'

/**
 * Trang toàn màn hình, che cả thanh tab. Dùng cho luồng buổi tập: giữa hiệp tập
 * cần hết chiều cao cho các dòng set, và không được lỡ tay chạm sang tab khác.
 * Nút ‹ và Escape lùi một bước — `onBack` quyết định lùi về đâu.
 */
export function Page({
  title,
  onBack,
  children,
  footer,
  action,
  tone,
  board,
}: {
  title: string
  onBack: () => void
  children: ReactNode
  /** vùng nút dính đáy trang, không cuộn theo nội dung */
  footer?: ReactNode
  action?: ReactNode
  /** màu của loại tập: nút chính, dấu tick và bảng điểm của trang lấy theo màu này */
  tone?: Tone
  /** bảng điểm nền màu, liền một mảng với thanh tiêu đề và cuộn theo nội dung */
  board?: ReactNode
}) {
  useOverlay(onBack)
  // Các bước của buổi tập dùng chung một khung: sang bước khác thì về đầu trang, không thì
  // mở bài từ cuối danh sách là set đầu tiên nằm khuất trên mép.
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0)
  }, [title])

  return (
    <div
      className="page"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-tone={tone}
      data-board={board ? true : undefined}
    >
      <div className="page-head">
        <button className="page-back" onClick={onBack} aria-label="Quay lại">
          <IconChevron className="ico" />
        </button>
        <strong className="truncate grow">{title}</strong>
        {action}
      </div>
      <StorageNotice />
      <div className="page-body" ref={body}>
        {board}
        {children}
      </div>
      {footer && <div className="page-foot">{footer}</div>}
    </div>
  )
}
