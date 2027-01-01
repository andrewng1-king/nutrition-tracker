import { describe, expect, it } from 'vitest'
import { matchName } from './format'

describe('matchName', () => {
  it('matches without diacritics', () => {
    expect(matchName('Đẩy ngực ngang', 'day nguc')).toBe(true)
    expect(matchName('Squat thanh Smith', 'squat')).toBe(true)
  })

  it('matches tokens that are not adjacent', () => {
    expect(matchName('Đẩy ngực ngang', 'day ngang')).toBe(true)
  })

  it('requires every token to be present', () => {
    expect(matchName('Đẩy ngực ngang', 'day vai')).toBe(false)
  })

  it('treats an empty query as matching everything', () => {
    expect(matchName('Lat pulldown', '  ')).toBe(true)
  })
})
