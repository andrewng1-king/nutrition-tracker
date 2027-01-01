import { useState, useSyncExternalStore } from 'react'
import { useSync } from '../lib/hooks'
import { problemStore, retryWrites } from '../lib/persistence'
import { downloadBackup } from '../lib/storage'
import { restoreFromAccount } from '../lib/sync'

/**
 * Báo khi dữ liệu trên máy không lưu được hoặc không đọc được. Nằm đầu mọi màn và mọi
 * trang phủ: đang tập mà máy đầy bộ nhớ thì phải thấy ngay, không đợi về màn chính.
 */
export function StorageNotice() {
  const problem = useSyncExternalStore(problemStore.subscribe, problemStore.get)
  const signedIn = Boolean(useSync().email)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!problem) return null

  const restore = async () => {
    setBusy(true)
    setNote(await restoreFromAccount())
    setBusy(false)
  }

  return (
    <aside className="storage-notice" role="alert">
      <strong>
        {problem === 'write' ? 'Chưa lưu được trên máy' : 'Không đọc được dữ liệu trên máy'}
      </strong>
      <p>
        {problem === 'write'
          ? 'Bộ nhớ trình duyệt có thể đã đầy. Đừng đóng app, hãy thử lưu lại hoặc tải file backup.'
          : `Bản gốc vẫn còn nguyên. Hãy nạp file backup ở Cài đặt${
              signedIn ? ' hoặc lấy lại từ tài khoản' : ''
            }. Những gì nhập bây giờ sẽ không được lưu.`}
      </p>
      <div className="row">
        {problem === 'write' && (
          <button className="btn sm" onClick={retryWrites}>
            Thử lưu lại
          </button>
        )}
        {problem === 'read' && signedIn && (
          <button className="btn sm" disabled={busy} onClick={() => void restore()}>
            Lấy lại từ tài khoản
          </button>
        )}
        <button className="btn sm" onClick={downloadBackup}>
          {problem === 'write' ? 'Tải file backup' : 'Tải bản gốc'}
        </button>
      </div>
      {note && <p>{note}</p>}
    </aside>
  )
}
