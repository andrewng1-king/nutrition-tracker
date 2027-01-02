import { Popup } from './Popup'
import type { Tone } from './Scoreboard'

/** Hỏi lại trước khi xoá thứ không lấy lại được. Giữ lại là nút chính. */
export function ConfirmPopup({
  title,
  text,
  yes,
  onYes,
  onNo,
  tone,
}: {
  title: string
  text: string
  /** chữ trên nút xoá */
  yes: string
  onYes: () => void
  onNo: () => void
  tone?: Tone
}) {
  return (
    <Popup label={title} onClose={onNo} tone={tone}>
      <p className="pop-title">{title}</p>
      <p className="pop-text">{text}</p>
      <button className="btn primary full" onClick={onNo}>
        Giữ lại
      </button>
      <button className="btn danger full" onClick={onYes}>
        {yes}
      </button>
    </Popup>
  )
}
