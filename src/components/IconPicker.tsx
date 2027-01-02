import { APP_ICONS, applyAppIcon, ICON_PREF, iconSrc, type AppIcon } from '../lib/appIcon'
import { usePref } from '../lib/hooks'

const LABELS: Record<AppIcon, string> = { lime: 'Lime', black: 'Đen' }

/** iPad đời mới tự nhận là Mac, chỉ khác ở chỗ có cảm ứng. */
const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false

/** Chọn màu icon app, kèm cách đổi icon đã nằm trên màn hình chính mà không mất dữ liệu. */
export function IconPicker() {
  const [icon, setIcon] = usePref<AppIcon>(ICON_PREF, 'lime', APP_ICONS)

  return (
    <section className="card col">
      <h2 className="h2">Icon app</h2>
      <div className="icon-pick">
        {APP_ICONS.map((key) => (
          <button
            key={key}
            aria-pressed={icon === key}
            onClick={() => {
              setIcon(key)
              applyAppIcon(key)
            }}
          >
            <img src={iconSrc(key)} alt="" width={76} height={76} />
            {LABELS[key]}
          </button>
        ))}
      </div>
      {isIOS() ? (
        <>
          <p className="dim" style={{ margin: 0 }}>
            iPhone giữ icon từ lúc cài, app không tự đổi được. Muốn đổi icon trên màn hình chính:
          </p>
          <ol className="icon-steps dim">
            <li>
              {isInstalled()
                ? 'Tải file backup hoặc đăng nhập đồng bộ trước.'
                : 'Mở app đang có trên màn hình chính, tải file backup hoặc đăng nhập đồng bộ ở đó. Safari không thấy dữ liệu của app đã cài.'}{' '}
              Bản cài lại bắt đầu trống.
            </li>
            <li>
              {isInstalled()
                ? 'Mở trang web của app bằng Safari, vào Cài đặt và chọn màu ở đó.'
                : 'Chọn màu ở trên.'}
            </li>
            <li>Trong Safari, bấm Chia sẻ rồi Thêm vào MH chính.</li>
            <li>
              Mở bản mới, nạp backup hoặc đăng nhập. Thấy đủ buổi tập rồi mới xoá icon cũ.
            </li>
          </ol>
        </>
      ) : (
        <p className="dim" style={{ margin: 0 }}>
          Icon trên tab đổi ngay. App đã cài có thể đổi chậm hơn hoặc phải cài lại. Nhớ tải file
          backup trước khi gỡ app.
        </p>
      )}
    </section>
  )
}
