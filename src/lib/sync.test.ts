// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Supabase giả: ba bảng nằm trong bộ nhớ, đủ các lệnh mà sync.ts gọi. */
const fake = vi.hoisted(() => {
  type Row = Record<string, unknown>
  const db: Record<string, Row[]> = { days: [], app_state: [], drafts: [] }
  let signIn: (event: string, session: unknown) => void = () => {}
  let tick = 0
  const from = (table: string) => {
    let after = ''
    const rows = () => db[table].filter((r) => !after || String(r.synced_at) > after)
    const query = {
      select: () => query,
      order: () => query,
      limit: () => query,
      gt: (_col: string, v: string) => ((after = v), query),
      maybeSingle: async () => ({ data: structuredClone(db[table][0] ?? null), error: null }),
      upsert: async (v: Row | Row[]) => {
        for (const row of [v].flat()) {
          db[table] = db[table].filter((r) => r.date !== row.date)
          db[table].push({ ...structuredClone(row), synced_at: String(++tick).padStart(6, '0') })
        }
        return { error: null }
      },
      then: (ok: (v: unknown) => unknown) => ok({ data: structuredClone(rows()), error: null }),
    }
    return query
  }
  return {
    db,
    signIn: () => signIn('SIGNED_IN', { user: { id: 'u1', email: 'test@example.com' } }),
    client: { from, auth: { onAuthStateChange: (cb: typeof signIn) => void (signIn = cb) } },
  }
})
vi.mock('./supabase', () => ({ supabase: fake.client }))

const KEY = 'nutrition-tracker-v1'
const META = 'nutrition-tracker-sync'
const day = (date: string, kg = 60) => ({ date, entries: [], weightKg: kg })

/** Mở app từ đầu với những gì đang có trong localStorage, rồi đăng nhập. */
async function boot() {
  vi.resetModules()
  const [sync, storage, persistence] = await Promise.all([
    import('./sync'),
    import('./storage'),
    import('./persistence'),
  ])
  sync.initSync()
  fake.signIn()
  await vi.waitFor(() => expect(sync.syncStore.get().email).toBeTruthy())
  await sync.flushSync()
  return { ...sync, ...storage, ...persistence }
}

beforeEach(() => {
  localStorage.clear()
  for (const t of Object.keys(fake.db)) fake.db[t] = []
})
afterEach(() => vi.restoreAllMocks())

describe('đồng bộ', () => {
  it('máy đọc hỏng không đẩy gì lên tài khoản, lấy lại được từ tài khoản', async () => {
    localStorage.setItem(KEY, JSON.stringify({ days: { '2026-12-01': day('2026-12-01') } }))
    await boot()
    expect(fake.db.days).toHaveLength(1)
    const account = structuredClone(fake.db)

    localStorage.setItem(KEY, 'hỏng')
    const app = await boot()
    expect(app.problemStore.get()).toBe('read')
    app.setSettings({ weightKg: 99 })
    app.setDayField('2026-12-01', { weightKg: 99 })
    expect(await app.flushSync()).toBe('unsaved')
    expect(fake.db).toEqual(account)
    expect(localStorage.getItem(KEY)).toBe('hỏng')

    expect(await app.restoreFromAccount()).toBeNull()
    expect(app.problemStore.get()).toBeNull()
    expect(app.store.get().days['2026-12-01'].weightKg).toBe(60)
    expect(app.store.get().settings.weightKg).toBe(60)
    expect(await app.flushSync()).toBe('synced')
  })

  it('kéo về mà máy không ghi được thì lần mở sau kéo lại', async () => {
    const app = await boot()
    fake.db.days.push({ date: '2026-12-02', data: day('2026-12-02'), updated_at: 5, synced_at: '900000' })
    const real = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
      if (k === KEY) throw new Error('quota')
      real.call(this, k, v)
    })
    await app.syncNow()
    expect(app.store.get().days['2026-12-02']).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(META)!).cursor).not.toBe('900000')
    spy.mockRestore()
    expect((await boot()).store.get().days['2026-12-02']).toBeTruthy()
  })

  it('lưu lại được sau khi lỗi thì ngày vừa sửa vẫn nằm trong danh sách chờ đẩy', async () => {
    const app = await boot()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    app.setDayField('2026-12-03', { weightKg: 61 })
    spy.mockRestore()
    app.retryWrites()
    expect(JSON.parse(localStorage.getItem(META)!).dirtyDays).toHaveProperty('2026-12-03')
  })

  it('máy kia chạy nhanh giờ thì lần sửa sau ở máy này vẫn thắng', async () => {
    const app = await boot()
    const ahead = Date.now() + 600_000
    app.setRestSec('x', 60)
    await app.flushSync()
    fake.db.app_state[0].data = { ...(fake.db.app_state[0].data as object), restSec: { x: 90 } }
    fake.db.app_state[0].updated_at = ahead
    await app.syncNow()
    expect(app.store.get().restSec.x).toBe(90)
    app.setRestSec('x', 120)
    await app.flushSync()
    expect(fake.db.app_state[0]).toMatchObject({ data: { restSec: { x: 120 } } })
    expect(fake.db.app_state[0].updated_at).toBeGreaterThan(ahead)
  })

  it('đổi cách tính ở máy này thì tài khoản cũng nhận cách tính cũ của buổi cũ', async () => {
    const app = await boot()
    const ex = app.allExercises().find((e) => e.perSide)!
    app.setLiftEntry('2026-12-04', ex.id, [{ kg: 20, reps: 10 }])
    app.saveExercise({ ...ex, perSide: undefined })
    await app.flushSync()
    const row = fake.db.days.find((r) => r.date === '2026-12-04')!
    expect(row.data).toMatchObject({ lifts: [{ rules: { perSide: true } }] })
  })

  it('dòng hỏng trên tài khoản không làm hỏng dữ liệu trên máy', async () => {
    const app = await boot()
    app.setDayField('2026-12-05', { weightKg: 61 })
    await app.flushSync()
    fake.db.days.push({ date: '2026-12-06', data: { lifts: 'x' }, updated_at: 5, synced_at: '900001' })
    await app.syncNow()
    expect(app.syncStore.get()).toMatchObject({ status: 'error', error: expect.stringContaining('2026-12-06') })
    expect(Object.keys(app.store.get().days)).toEqual(['2026-12-05'])
  })
})
