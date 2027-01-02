import { readPref } from './hooks'

/** Màu icon app. Nhớ riêng từng máy, không đồng bộ: mỗi máy có màn hình chính riêng. */
export type AppIcon = 'lime' | 'black'
export const APP_ICONS = ['lime', 'black'] as const
export const ICON_PREF = 'app-icon'

/** File trong public/. Manifest đen do vite.config.ts sinh ra lúc build. */
const FILES: Record<AppIcon, { svg: string; png: string; manifest: string }> = {
  lime: { svg: './icon.svg', png: './icon-192.png', manifest: './manifest.webmanifest' },
  black: {
    svg: './icon-black.svg',
    png: './icon-black-192.png',
    manifest: './manifest-black.webmanifest',
  },
}

export const iconSrc = (icon: AppIcon) => FILES[icon].svg

export const readAppIcon = () => readPref<AppIcon>(ICON_PREF, 'lime', APP_ICONS)

/**
 * Trỏ icon tab, icon màn hình chính và manifest sang màu đã chọn. Icon đã nằm trên
 * màn hình chính thì hệ điều hành giữ, trang web không đổi được: chỉ lần thêm vào
 * màn hình chính sau đó mới lấy màu mới.
 */
export function applyAppIcon(icon: AppIcon) {
  const { svg, png, manifest } = FILES[icon]
  const point = (rel: string, href: string) =>
    document.querySelector(`link[rel="${rel}"]`)?.setAttribute('href', href)
  point('icon', svg)
  point('apple-touch-icon', png)
  point('manifest', manifest)
}
