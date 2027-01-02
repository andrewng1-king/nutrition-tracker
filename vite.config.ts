import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa'

const icons = (name: string) => [
  { src: `${name}-192.png`, sizes: '192x192', type: 'image/png' },
  { src: `${name}-512.png`, sizes: '512x512', type: 'image/png' },
  { src: `${name}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]

const manifest: Partial<ManifestOptions> = {
  name: 'Fitness Tracker',
  short_name: 'Fitness',
  description: 'Theo dõi buổi tạ, calisthenic, chạy bộ và số đo cơ thể',
  lang: 'vi',
  theme_color: '#0a0c0a',
  background_color: '#0a0c0a',
  display: 'standalone',
  orientation: 'portrait',
  start_url: './',
  icons: icons('icon'),
}

/** Manifest thứ hai, chỉ khác icon: app trỏ sang file này khi chọn icon đen. */
const blackManifest: Plugin = {
  name: 'black-icon-manifest',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'manifest-black.webmanifest',
      source: JSON.stringify({ ...manifest, icons: icons('icon-black') }),
    })
  },
}

export default defineConfig({
  base: './',
  // Tôn trọng PORT do môi trường cấp; không có thì về cổng quen thuộc của dự án.
  server: { port: Number(process.env.PORT) || 5180 },
  plugins: [
    react(),
    blackManifest,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
  },
})
