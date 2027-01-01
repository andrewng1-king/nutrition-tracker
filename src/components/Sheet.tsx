import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useOverlay } from '../lib/hooks'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  action?: ReactNode
  className?: string
}

/** Gắn vào `body` như `Popup` — vuốt trên nền mờ không được cuộn trang phía sau. */
export function Sheet({ title, onClose, children, action, className }: Props) {
  useOverlay(onClose)

  return createPortal(
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={className ? `sheet ${className}` : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="sheet-head">
          <strong className="truncate">{title}</strong>
          <div className="row">
            {action}
            <button className="btn sm" onClick={onClose} aria-label="Đóng">
              Đóng
            </button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
