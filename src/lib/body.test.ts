import { expect, it } from 'vitest'
import { lastWaist } from './body'
import type { AppData } from './types'

const data = {
  days: {
    '2026-09-01': { waistCm: 84 },
    '2026-12-07': { waistCm: 80.3, weightKg: 60.6 },
    '2026-12-28': { waistCm: 79 },
    '2026-12-30': { waistCm: 0 },
  },
} as unknown as AppData

it('vòng eo lần gần nhất, và trước một ngày', () => {
  expect(lastWaist(data)).toBe(79)
  expect(lastWaist(data, '2026-12-28')).toBe(80.3)
  expect(lastWaist(data, '2026-09-01')).toBeUndefined()
})
