import { clearDraftsOf } from '../lib/draft'
import { deleteExercises } from '../lib/storage'
import type { Exercise } from '../lib/types'
import { IconTrash } from './icons'
import { Popup } from './Popup'

/** Hỏi lại trước khi xoá hẳn bài khỏi app, và nói rõ thứ gì mất, thứ gì còn. */
export function DeleteExercises({
  exercises,
  onClose,
  onDeleted,
}: {
  exercises: Exercise[]
  onClose: () => void
  onDeleted: () => void
}) {
  const one = exercises.length === 1
  return (
    <Popup label="Xoá bài khỏi app" onClose={onClose}>
      <IconTrash className="popup-ico danger" />
      <p style={{ margin: 0, textAlign: 'center', fontWeight: 600 }}>
        {one ? `Xoá “${exercises[0].name}” khỏi app?` : `Xoá ${exercises.length} bài khỏi app?`}
      </p>
      {!one && (
        <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
          {exercises.map((ex) => ex.name).join(', ')}
        </p>
      )}
      <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
        {one ? 'Bài này' : 'Các bài này'} sẽ không còn trong danh sách, buổi mẫu và gợi ý. Những
        buổi đã tập giữ nguyên số liệu, và bạn khôi phục được ở cuối danh sách bài.
      </p>
      <div className="grid2">
        <button className="btn full" onClick={onClose}>
          Giữ lại
        </button>
        <button
          className="btn danger full"
          onClick={() => {
            const ids = exercises.map((ex) => ex.id)
            deleteExercises(ids)
            clearDraftsOf(ids)
            onDeleted()
          }}
        >
          {one ? 'Xoá bài' : `Xoá ${exercises.length} bài`}
        </button>
      </div>
    </Popup>
  )
}
