import { useState } from 'react'
import { shortDate } from '../lib/format'
import type { PastNote } from '../lib/notes'

/** Ghi chú của lần trước, đặt ở đầu trang để đọc trước khi vào set. */
export function LastNote({ note }: { note?: PastNote }) {
  if (!note) return null
  return (
    <p className="note-last">
      <span>Ghi chú {shortDate(note.date)}</span>
      {note.text}
    </p>
  )
}

/**
 * Ô ghi chú: chưa có gì thì chỉ là một nút chữ, bấm mới mở ô gõ. Lưu theo từng chữ nên
 * không có nút lưu; xoá trắng là bỏ ghi chú.
 */
export function NoteField({
  label,
  placeholder,
  value,
  onSave,
}: {
  label: string
  placeholder: string
  value: string
  onSave: (text: string) => void
}) {
  const [text, setText] = useState(value)
  const [open, setOpen] = useState(value !== '')

  if (!open) {
    return (
      <button className="note-add" onClick={() => setOpen(true)}>
        + {label}
      </button>
    )
  }
  return (
    <label className="note-field">
      <span>{label}</span>
      <textarea
        rows={2}
        maxLength={300}
        placeholder={placeholder}
        value={text}
        autoFocus={value === ''}
        onChange={(e) => {
          setText(e.target.value)
          onSave(e.target.value)
        }}
        onBlur={() => {
          if (text.trim() === '') setOpen(false)
        }}
      />
    </label>
  )
}
