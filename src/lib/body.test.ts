import { describe, expect, it } from 'vitest'
import { lastMeasure, measureNote, measures } from './body'
import type { AppData } from './types'

const data = {
  days: {
    '2026-09-01': { waistCm: 84 },
    '2026-12-07': { waistCm: 80.3, weightKg: 60.6 },
    '2026-12-28': { waistCm: 79 },
    '2026-12-30': { waistCm: 0 },
  },
} as unknown as AppData
const today = '2026-12-31'

describe('measures', () => {
  it('chỉ lấy ngày có đo trong khung, cũ trước', () => {
    expect(measures(data, 'waistCm', 30, today)).toEqual([
      { date: '2026-12-07', value: 80.3 },
      { date: '2026-12-28', value: 79 },
    ])
    expect(measures(data, 'weightKg', 7, today)).toEqual([])
  })
})

describe('lastMeasure', () => {
  it('lần đo gần nhất, và trước một ngày', () => {
    expect(lastMeasure(data, 'waistCm')?.value).toBe(79)
    expect(lastMeasure(data, 'waistCm', '2026-12-28')?.value).toBe(80.3)
    expect(lastMeasure(data, 'weightKg', '2026-12-07')).toBeUndefined()
  })
})

describe('measureNote', () => {
  const note = (days: number) =>
    measureNote(measures(data, 'waistCm', days, today), lastMeasure(data, 'waistCm')!, 'cm')
  it('đổi bao nhiêu so với đầu khung', () => {
    expect(note(30)).toBe('Giảm 1,3 cm từ 07/12.')
    expect(measureNote([{ date: '2026-12-01', value: 60 }, { date: today, value: 60.4 }], { date: today, value: 60.4 }, 'kg')).toBe('Tăng 0,4 kg từ 01/12.')
    expect(measureNote([{ date: '2026-12-01', value: 60 }, { date: today, value: 60 }], { date: today, value: 60 }, 'kg')).toBe('Bằng lúc 01/12.')
  })
  it('một lần đo, hoặc khung này chưa đo', () => {
    expect(note(7)).toBe('Đo ngày 28/12. Đo thêm lần nữa để thấy thay đổi.')
    expect(note(2)).toBe('Lần đo gần nhất là 28/12. Hôm nay đo lại.')
  })
})
