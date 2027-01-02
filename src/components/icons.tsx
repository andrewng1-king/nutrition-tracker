interface Props {
  className?: string
}

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function IconToday({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.2v4.8l3.2 2" />
    </svg>
  )
}

export function IconHistory({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M4 19V9M9.3 19V5M14.7 19v-6.5M20 19v-9.5" />
    </svg>
  )
}

export function IconSettings({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.4" />
      <circle cx="8" cy="17" r="2.4" />
    </svg>
  )
}

export function IconLift({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M3 9.6v4.8M6.2 7.4v9.2M17.8 7.4v9.2M21 9.6v4.8M6.2 12h11.6" />
    </svg>
  )
}

/** Giày chạy — nhãn "Chạy bộ" ở thanh loại ngày, dễ nhận ra hơn hình người chạy. */
export function IconShoe({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M2.6 16.8V11c0-.5.5-.9 1-.8l2.6.5c.6.1 1.2 0 1.7-.4l2-1.6c.5-.4 1.3-.3 1.7.2l1.2 1.5c.4.5 1 .8 1.6.9l4 .8c1.4.3 2.4 1.5 2.4 2.9v1.8a1 1 0 0 1-1 1H3.6a1 1 0 0 1-1-1Z" />
      <path d="M2.6 14.6h18.9M8.2 10.5l1.5 2.2M11.6 8.6l1.6 2.3" />
    </svg>
  )
}

/**
 * Đồng hồ tốc độ kiểu công-tơ-mét xe máy — nhãn "Turbo" khi ngày chạy có thêm
 * calisthenic. Kim vẽ riêng để CSS quay được lúc kích hoạt.
 */
export function IconTurbo({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M3.6 18.4a9.4 9.4 0 1 1 16.8 0" />
      <path d="M5.2 9.1l1.5 1M12 5.6v1.8M18.8 9.1l-1.5 1" />
      <g
        className="turbo-needle"
        style={{ transformBox: 'view-box', transformOrigin: '12px 18.4px' }}
      >
        <path d="M12 18.4 16.4 12" />
      </g>
      <circle cx="12" cy="18.4" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Mũi tên xuống — nút mở/thu gọn chi tiết buổi tập. */
export function IconChevron({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    </svg>
  )
}

/** Dấu tick — set đã làm xong. */
export function IconCheck({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.6}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

/**
 * Dấu − / + của ô số. Vẽ bằng nét thay vì gõ ký tự: dấu trừ của mỗi font nằm một
 * độ cao khác nhau, nên ký tự không bao giờ đứng đúng tâm nút trên mọi máy.
 */
export function IconMinus({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.2}>
      <path d="M6 12h12" />
    </svg>
  )
}

export function IconPlus({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.2}>
      <path d="M6 12h12M12 6v12" />
    </svg>
  )
}

/** Biểu đồ cột — nút chọn kiểu biểu đồ volume. */
export function IconChartBar({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M5 20V11M12 20V5M19 20v-6" strokeWidth={2.6} />
    </svg>
  )
}

/** Biểu đồ đường. */
export function IconChartLine({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M4 17l5-5 4 3 7-8" />
      <path d="M4 20h16" />
    </svg>
  )
}

/** Thanh ngang so hai kỳ. */
export function IconChartCompare({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M4 6h13M4 10h9M4 15h15M4 19h11" strokeWidth={2.2} />
    </svg>
  )
}

/** Người đi bộ — đi bộ dốc sau buổi tạ. */
export function IconWalk({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <circle cx="13" cy="4" r="1.2" />
      <path d="M7 21l3-4M16 21l-2-4-3-3 1-6M6 12l2-3 4-1 3 3 3 1" />
    </svg>
  )
}

/** Mũi tên thẳng xuống — nấc drop set, tụt tạ từ set bên trên. */
export function IconArrowDown({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.2}>
      <path d="M12 4v15M6.5 13.5 12 19l5.5-5.5" />
    </svg>
  )
}

/** Dấu × — xoá một nấc drop. */
export function IconX({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.2}>
      <path d="M7 7l10 10M17 7 7 17" />
    </svg>
  )
}

/** Thùng rác — ô đỏ lộ ra khi lướt set sang trái. */
export function IconTrash({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M4.5 7h15M9.5 7V4.8a.8.8 0 0 1 .8-.8h3.4a.8.8 0 0 1 .8.8V7" />
      <path d="M6.5 7l.9 12.2a1.9 1.9 0 0 0 1.9 1.8h5.4a1.9 1.9 0 0 0 1.9-1.8L17.5 7M10.2 11v6M13.8 11v6" />
    </svg>
  )
}

/** Đám mây — trạng thái đồng bộ. */
export function IconCloud({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M7.2 18.5h9.9a4.4 4.4 0 0 0 .6-8.8 6 6 0 0 0-11.5 1.6 3.6 3.6 0 0 0 1 7.2Z" />
    </svg>
  )
}

/** Tua vít — nút công cụ dev ở góc trái dưới. */
export function IconScrewdriver({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M14.2 4.1 19.9 9.8a1 1 0 0 1 0 1.4l-1.4 1.4a1 1 0 0 1-1.4 0L11.4 6.9a1 1 0 0 1 0-1.4l1.4-1.4a1 1 0 0 1 1.4 0Z" />
      <path d="m12.8 8.3-2.5 2.5M10.9 12.2 6.2 16.9l-2.1 3.9 3.9-2.1 4.7-4.7" />
    </svg>
  )
}

/** Hai vạch ngang — bằng lần trước. */
export function IconEqual({ className }: Props) {
  return (
    <svg {...base} className={className} strokeWidth={2.4}>
      <path d="M6 9.5h12M6 14.5h12" />
    </svg>
  )
}

/** Trăng khuyết — ngày nghỉ. */
export function IconMoon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
    </svg>
  )
}

/** Người đu xà — calisthenic. */
export function IconPullUp({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M3 4h18M8 4v5M16 4v5" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="m8 9 2 6v5M16 9l-2 6v5" />
    </svg>
  )
}

export function IconShare({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M12 15V3M7.5 7.2 12 2.8l4.5 4.4M5 12v7.5h14V12" />
    </svg>
  )
}

export function IconDownload({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M12 4v11M7.5 11l4.5 4.4 4.5-4.4M5 19.5h14" />
    </svg>
  )
}

/** Biểu tượng chính thức của Spotify (từ simple-icons): giữ nguyên hình, một màu, không dưới 21px. */
export function IconSpotify({ className }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
    </svg>
  )
}

/** Tay cầm để kéo đổi chỗ. */
export function IconGrip({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M5 9h14M5 15h14" />
    </svg>
  )
}

/** Đồng hồ quay ngược: phát lại từ đầu. */
export function IconRestart({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7.5V12l3.2 1.9" />
    </svg>
  )
}

export function IconPlay({ className }: Props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7.5 4.2v15.6L20 12z" />
    </svg>
  )
}

export function IconPause({ className }: Props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" />
    </svg>
  )
}
