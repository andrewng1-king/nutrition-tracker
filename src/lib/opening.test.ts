import { describe, expect, it } from 'vitest'
import { countAt, rollChars, splitRoll } from './opening'

describe('splitRoll', () => {
  it('số rep sau dấu × đứng yên', () => {
    expect(splitRoll('52,5 × 6')).toEqual(['52,5', ' × 6'])
    expect(splitRoll('+5 × 12')).toEqual(['+5', ' × 12'])
  })

  it('số set và số rep không bao giờ quay', () => {
    for (const text of ['16 rep', '18 set', '4 set, mỗi tay', '10rep']) {
      expect(splitRoll(text)).toEqual(['', text])
    }
  })

  it('mục tiêu sau dấu / đứng yên', () => {
    expect(splitRoll('4/6')).toEqual(['4', '/6'])
  })

  it('pace, giờ, số nghìn và số rút gọn quay cả con số', () => {
    for (const num of ['6:27', '1:02:05', '19.010', '9,1k', '852']) {
      expect(splitRoll(num)).toEqual([num, ''])
    }
    expect(splitRoll('3 buổi')).toEqual(['3', ' buổi'])
  })

  it('không có số, hoặc toàn số 0, thì đứng yên', () => {
    for (const text of ['mới', 'đặt mốc', '–', '', '0', '0:00', '0/6']) {
      expect(splitRoll(text)).toEqual(['', text])
    }
  })
})

describe('rollChars', () => {
  it('ghép lại đúng con số ban đầu', () => {
    expect(rollChars('19.010').map((c) => c.char).join('')).toBe('19.010')
  })

  it('chữ số đầu chạy từ 0, chữ số sau quay thêm một vòng, dấu đứng yên', () => {
    const [a, dot, b] = rollChars('3.2')
    expect(a.strip).toEqual(['0', '1', '2'])
    expect(dot.strip).toEqual([])
    expect(b.strip).toEqual([...'0123456789', '0', '1'])
  })
})

describe('countAt', () => {
  it('bắt đầu từ 0 và dừng đúng con số, giữ nguyên cách viết', () => {
    expect(countAt('6:00', 0)).toBe('0:00')
    expect(countAt('6:00', 0.5)).toBe('3:00')
    expect(countAt('1:00:00', 0.5)).toBe('0:30:00')
    expect(countAt('9,0k', 0.5)).toBe('4,5k')
    expect(countAt('5.000', 0.5)).toBe('2.500')
    expect(countAt('19.010', 1)).toBe('19.010')
  })

  it('số rep đứng yên', () => {
    expect(countAt('16 rep', 0)).toBe('16 rep')
  })
})
