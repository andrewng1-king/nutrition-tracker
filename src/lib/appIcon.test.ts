// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { applyAppIcon, readAppIcon } from './appIcon'

const href = (rel: string) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute('href')

beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML =
    '<link rel="icon" href="x"><link rel="apple-touch-icon" href="x"><link rel="manifest" href="x">'
})

describe('icon app', () => {
  it('mặc định lime, nhớ màu đã chọn, giá trị lạ thì về lime', () => {
    expect(readAppIcon()).toBe('lime')
    localStorage.setItem('nt-pref:app-icon', 'black')
    expect(readAppIcon()).toBe('black')
    localStorage.setItem('nt-pref:app-icon', 'pink')
    expect(readAppIcon()).toBe('lime')
  })

  it('đổi cả icon tab, icon màn hình chính và manifest, đổi lại được', () => {
    applyAppIcon('black')
    expect([href('icon'), href('apple-touch-icon'), href('manifest')]).toEqual([
      './icon-black.svg',
      './icon-black-192.png',
      './manifest-black.webmanifest',
    ])
    applyAppIcon('lime')
    expect([href('icon'), href('apple-touch-icon'), href('manifest')]).toEqual([
      './icon.svg',
      './icon-192.png',
      './manifest.webmanifest',
    ])
  })

  it('bản dev không có manifest thì vẫn chạy', () => {
    document.querySelector('link[rel="manifest"]')!.remove()
    expect(() => applyAppIcon('black')).not.toThrow()
  })
})
