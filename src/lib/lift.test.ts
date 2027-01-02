import { describe, expect, it } from 'vitest'
import {
  bestE1rm,
  compareWithPrevious,
  e1rm,
  entryReps,
  entryVolume,
  exerciseHistory,
  isSessionLocked,
  kgLabel,
  kgStepFor,
  lastChange,
  lastSetsFor,
  planFromTemplate,
  priorBestE1rm,
  recentSessions,
  reliableE1rm,
  sessionPrs,
  setVolume,
  shortSet,
  stalledLifts,
  stepValue,
  suggestDropKg,
  summarize,
  swapOptions,
  topSet,
} from './lift'
import { DEFAULT_SETTINGS } from './dayTypes'
import type { AppData, DayLog, Exercise, LiftEntry } from './types'

const dbRow: Exercise = {
  id: 'db-row',
  name: 'Dumbbell row',
  group: 'back',
  subs: ['back-lat-low', 'back-mid'],
  mode: 'gym',
  gear: 'db',
  perSide: true,
}

const pulldown: Exercise = {
  id: 'lat-pulldown',
  name: 'Lat pulldown',
  group: 'back',
  mode: 'gym',
  gear: 'stack',
}

const squat: Exercise = {
  id: 'smith-squat',
  name: 'Squat thanh Smith',
  group: 'legs',
  mode: 'gym',
  gear: 'smith',
  perSide: true,
}

function entry(exerciseId: string, sets: [number, number][]): LiftEntry {
  return {
    id: `e-${exerciseId}`,
    exerciseId,
    ts: 0,
    sets: sets.map(([kg, reps]) => ({ kg, reps })),
  }
}

function appData(days: Record<string, LiftEntry[]>): AppData {
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS },
    customFoods: [],
    customExercises: [],
    days: Object.fromEntries(
      Object.entries(days).map(([date, lifts]) => [date, { date, entries: [], lifts }]),
    ),
    templates: [],
    workoutTemplates: [],
    lastAmounts: {},
    lastCosts: {},
    recent: {},
    restSec: {},
  }
}

describe('volume', () => {
  it('doubles a per-side load — 22kg mỗi tay là 44kg rời sàn mỗi rep', () => {
    expect(setVolume(dbRow, { kg: 22, reps: 10 })).toBe(440)
  })

  it('leaves a stack number alone', () => {
    expect(setVolume(pulldown, { kg: 60, reps: 6 })).toBe(360)
  })

  it('sums every set of an exercise', () => {
    expect(entryVolume(dbRow, entry('db-row', [[22, 10], [20, 10]]))).toBe(840)
  })

  it('doubles reps for a one-side-at-a-time exercise, on top of per-side kg', () => {
    const calf: Exercise = { ...squat, id: 'calf', unilateral: true }
    // đĩa 10 kg mỗi đầu thanh = 20 kg trên một chân, 12 rep mỗi chân
    expect(setVolume(calf, { kg: 10, reps: 12 })).toBe(480)
    expect(setVolume(calf, { kg: 10, reps: 12, drops: [{ kg: 5, reps: 8 }] })).toBe(640)
  })

  it('keeps 1RM per side for a unilateral exercise', () => {
    expect(e1rm({ ...dbRow, unilateral: true }, { kg: 22, reps: 10 })).toBe(e1rm(dbRow, { kg: 22, reps: 10 }))
  })
})

describe('isSessionLocked', () => {
  const exById = new Map([dbRow, pulldown].map((e) => [e.id, e]))
  const pullUp: Exercise = { ...pulldown, id: 'pull-up', mode: 'calisthenic', gear: 'body' }
  const withCali = new Map([...exById, [pullUp.id, pullUp]])
  const day = (date: string, extra: Partial<DayLog> = {}): DayLog => ({
    date,
    entries: [],
    lifts: [entry('db-row', [[22, 10]])],
    ...extra,
  })

  it('stays open today until Hoàn thành is pressed', () => {
    expect(isSessionLocked(day('2026-09-15'), 'gym', exById, '2026-09-15')).toBe(false)
    expect(
      isSessionLocked(day('2026-09-15', { liftDone: ['gym'] }), 'gym', exById, '2026-09-15'),
    ).toBe(true)
  })

  it('treats any logged past day as finished', () => {
    expect(isSessionLocked(day('2026-09-14'), 'gym', exById, '2026-09-15')).toBe(true)
  })

  it('never locks a mode with nothing logged', () => {
    expect(
      isSessionLocked(day('2026-09-15', { liftDone: ['calisthenic'] }), 'calisthenic', withCali, '2026-09-15'),
    ).toBe(false)
    expect(isSessionLocked(undefined, 'gym', exById, '2026-09-15')).toBe(false)
  })

  it('locks gym and calisthenic separately', () => {
    const both = day('2026-09-15', {
      lifts: [entry('db-row', [[22, 10]]), entry('pull-up', [[0, 8]])],
      liftDone: ['gym'],
    })
    expect(isSessionLocked(both, 'gym', withCali, '2026-09-15')).toBe(true)
    expect(isSessionLocked(both, 'calisthenic', withCali, '2026-09-15')).toBe(false)
  })
})

describe('topSet', () => {
  it('picks the heaviest set', () => {
    expect(topSet(entry('x', [[40, 15], [55, 8]]))).toEqual({ kg: 55, reps: 8 })
  })

  it('breaks a tie on reps', () => {
    expect(topSet(entry('x', [[55, 8], [55, 12]]))).toEqual({ kg: 55, reps: 12 })
  })

  it('returns undefined for an empty entry', () => {
    expect(topSet(entry('x', []))).toBeUndefined()
  })
})

describe('e1rm', () => {
  it('applies Epley on the effective load', () => {
    // 22kg mỗi tay = 44kg, 10 rep -> 44 × (1 + 10/30)
    expect(e1rm(dbRow, { kg: 22, reps: 10 })).toBeCloseTo(58.67, 2)
  })

  it('equals the bar weight at a single rep', () => {
    expect(e1rm(pulldown, { kg: 60, reps: 1 })).toBeCloseTo(62, 2)
  })

  it('is 0 for a set that never happened', () => {
    expect(e1rm(pulldown, { kg: 60, reps: 0 })).toBe(0)
  })

  it('flags high-rep sets as unreliable — Epley thổi số trên 12 rep', () => {
    expect(reliableE1rm({ kg: 8, reps: 12 })).toBe(true)
    expect(reliableE1rm({ kg: 8, reps: 18 })).toBe(false)
  })

  it('takes the best set of the entry', () => {
    expect(bestE1rm(pulldown, entry('lat-pulldown', [[50, 10], [60, 6]]))).toBeCloseTo(72, 2)
  })
})

describe('kgLabel', () => {
  it('marks per-side loads so 22 is never read as the total', () => {
    expect(kgLabel(dbRow, 22)).toBe('22 kg/bên')
    expect(kgLabel(pulldown, 60)).toBe('60 kg')
  })

  it('keeps the comma decimal used on the machine', () => {
    expect(kgLabel(squat, 22.5)).toBe('22,5 kg/bên')
  })
})

describe('summarize', () => {
  it('counts exercises, sets, reps and total volume', () => {
    const map = new Map([
      [dbRow.id, dbRow],
      [pulldown.id, pulldown],
    ])
    const s = summarize(
      [entry('db-row', [[22, 10], [20, 10]]), entry('lat-pulldown', [[60, 6]])],
      map,
    )
    expect(s).toEqual({ exercises: 2, sets: 3, reps: 26, volume: 840 + 360 })
  })

  it('skips an entry whose exercise was deleted rather than crashing', () => {
    expect(summarize([entry('gone', [[10, 10]])], new Map()).volume).toBe(0)
  })
})

describe('exerciseHistory', () => {
  const data = appData({
    '2026-09-01': [entry('db-row', [[20, 10]])],
    '2026-09-04': [entry('db-row', [[22, 10]]), entry('lat-pulldown', [[60, 6]])],
  })

  it('returns one point per day, oldest first', () => {
    const points = exerciseHistory(data, dbRow)
    expect(points.map((p) => p.date)).toEqual(['2026-09-01', '2026-09-04'])
    expect(points[1].top).toEqual({ kg: 22, reps: 10 })
  })

  it('ignores days after the end date', () => {
    expect(exerciseHistory(data, dbRow, '2026-09-02')).toHaveLength(1)
  })

  it('finds the previous session to prefill from', () => {
    expect(lastSetsFor(data, 'db-row', '2026-09-04')).toEqual({
      date: '2026-09-01',
      sets: [{ kg: 20, reps: 10 }],
    })
  })

  it('has no previous session on the first ever day', () => {
    expect(lastSetsFor(data, 'db-row', '2026-09-01')).toBeUndefined()
  })

  it('reports the record set before today, so a PR is only new ground', () => {
    // 20kg mỗi tay × 10 = 40 × (1 + 1/3) = 53,33
    expect(priorBestE1rm(data, dbRow, '2026-09-04')).toBeCloseTo(53.33, 2)
    expect(priorBestE1rm(data, dbRow, '2026-09-01')).toBe(0)
  })
})

const pullUp: Exercise = {
  id: 'pull-up',
  name: 'Pull-Up',
  group: 'back',
  mode: 'calisthenic',
  gear: 'body',
}

describe('bodyweight exercises', () => {
  it('counts the body as the load so a bare-hands set is not volume 0', () => {
    expect(setVolume(pullUp, { kg: 0, reps: 8 }, 60)).toBe(480)
  })

  it('adds a weight belt on top of bodyweight', () => {
    expect(setVolume(pullUp, { kg: 10, reps: 5 }, 60)).toBe(350)
  })

  it('never doubles a bodyweight load — perSide does not apply', () => {
    const odd: Exercise = { ...pullUp, perSide: true }
    expect(setVolume(odd, { kg: 0, reps: 10 }, 60)).toBe(600)
  })

  it('labels bare-hands and added load differently', () => {
    expect(kgLabel(pullUp, 0)).toBe('tay không')
    expect(kgLabel(pullUp, 7.5)).toBe('+7,5 kg')
  })
})

describe('lastChange', () => {
  it('compares the latest session with the one before, in %', () => {
    const data = appData({
      '2026-09-01': [entry('lat-pulldown', [[50, 10], [50, 10]])],
      '2026-09-04': [entry('lat-pulldown', [[55, 10]])],
    })
    const c = lastChange(data, pulldown, 0)!
    // 1RM: 50×(1+10/30) -> 55×(1+10/30) = +10%
    expect(c.e1rm).toBeCloseTo(10)
    // volume: 1000 -> 550
    expect(c.volume).toBeCloseTo(-45)
  })

  it('needs two sessions', () => {
    const data = appData({ '2026-09-01': [entry('lat-pulldown', [[50, 10]])] })
    expect(lastChange(data, pulldown, 0)).toBeNull()
  })
})

describe('dropset', () => {
  const drop = { kg: 60, reps: 10, drops: [{ kg: 45, reps: 8 }, { kg: 30, reps: 6 }] }

  it('adds every drop to volume — cả chuỗi là việc thật đã làm', () => {
    expect(setVolume(pulldown, drop)).toBe(600 + 360 + 180)
  })

  it('counts a dropset as one set but every rep', () => {
    const e: LiftEntry = { id: 'x', exerciseId: pulldown.id, ts: 0, sets: [drop] }
    expect(summarize([e], new Map([[pulldown.id, pulldown]])).sets).toBe(1)
    expect(entryReps(e)).toBe(24)
  })

  it('reads only the head set for 1RM — nấc sau đã mỏi, kéo ước tính xuống sai', () => {
    expect(e1rm(pulldown, drop)).toBeCloseTo(80, 5)
  })

  it('doubles per-side drops the same way as the head set', () => {
    expect(setVolume(dbRow, { kg: 20, reps: 10, drops: [{ kg: 14, reps: 8 }] })).toBe(400 + 224)
  })

  it('prints the chain compactly', () => {
    expect(shortSet(drop)).toBe('60×10↘45×8↘30×6')
    expect(shortSet({ kg: 22.5, reps: 8 })).toBe('22,5×8')
  })

  it('suggests the next drop about 20% lighter, rounded down to the plate step', () => {
    expect(suggestDropKg(60, 2.5)).toBe(47.5)
    expect(suggestDropKg(47.5, 2.5)).toBe(37.5)
    expect(suggestDropKg(0, 2.5)).toBe(0)
  })
})

describe('stepValue', () => {
  it('moves one plate step', () => {
    expect(stepValue(47.5, 2.5, 1)).toBe(50)
    expect(stepValue(47.5, 2.5, -1)).toBe(45)
  })

  it('snaps an off-step number to the next plate in the pressed direction', () => {
    expect(stepValue(46, 2.5, 1)).toBe(47.5)
    expect(stepValue(46, 2.5, -1)).toBe(45)
  })

  it('never goes below zero', () => {
    expect(stepValue(1, 2.5, -1)).toBe(0)
    expect(stepValue(0, 1, -1)).toBe(0)
  })

  it('does not leak float noise', () => {
    expect(stepValue(1.25, 1.25, 1)).toBe(2.5)
    expect(stepValue(0.2, 0.1, 1)).toBe(0.3)
  })

  it('uses 2,5 unless the exercise overrides it', () => {
    expect(kgStepFor(pulldown)).toBe(2.5)
    expect(kgStepFor({ ...pulldown, kgStep: 5 })).toBe(5)
  })
})

describe('recentSessions', () => {
  const map = new Map([
    [dbRow.id, dbRow],
    [pulldown.id, pulldown],
    [squat.id, squat],
    [pullUp.id, pullUp],
  ])

  it('lists earlier sessions of the mode, newest first, up to the limit', () => {
    const data = appData({
      '2026-09-01': [entry('db-row', [[20, 10]])],
      '2026-09-02': [entry('pull-up', [[0, 8]])],
      '2026-09-03': [entry('smith-squat', [[20, 8]])],
      '2026-09-04': [entry('lat-pulldown', [[55, 10]])],
    })
    const found = recentSessions(data, 'gym', '2026-09-05', map, 2)
    expect(found.map((s) => s.date)).toEqual(['2026-09-04', '2026-09-03'])
  })

  it('ignores the day being planned and days of the other mode', () => {
    const data = appData({
      '2026-09-04': [entry('pull-up', [[0, 8]])],
      '2026-09-05': [entry('db-row', [[20, 10]])],
    })
    expect(recentSessions(data, 'gym', '2026-09-05', map)).toEqual([])
  })
})

describe('compareWithPrevious', () => {
  const map = new Map([
    [dbRow.id, dbRow],
    [pulldown.id, pulldown],
    [squat.id, squat],
  ])

  it('compares with the latest session that trained the same muscle groups', () => {
    const data = appData({
      '2026-09-01': [entry('lat-pulldown', [[50, 10]])],
      '2026-09-03': [entry('smith-squat', [[20, 8]])],
    })
    const c = compareWithPrevious(data, 'gym', '2026-09-05', [entry('lat-pulldown', [[55, 10]])], map)
    expect(c?.date).toBe('2026-09-01')
    expect(c?.volume).toBe(500)
    expect(c?.pct).toBeCloseTo(10, 5)
  })

  it('compares only the volume of the groups both sessions trained', () => {
    const legPress: Exercise = { id: 'leg-press', name: 'Leg press', group: 'legs', mode: 'gym', gear: 'stack' }
    const withLegs = new Map([...map, [legPress.id, legPress]])
    const data = appData({
      '2026-09-01': [entry('lat-pulldown', [[50, 10]]), entry('leg-press', [[100, 10]])],
    })
    const c = compareWithPrevious(data, 'gym', '2026-09-05', [entry('lat-pulldown', [[55, 10]])], withLegs)
    expect(c?.groups).toEqual(['back'])
    expect(c?.volume).toBe(500)
    expect(c?.pct).toBeCloseTo(10, 5)
  })

  it('has nothing to compare when no earlier session shares the groups', () => {
    const data = appData({ '2026-09-03': [entry('smith-squat', [[20, 8]])] })
    expect(
      compareWithPrevious(data, 'gym', '2026-09-05', [entry('lat-pulldown', [[55, 10]])], map),
    ).toBeUndefined()
  })
})

describe('sessionPrs', () => {
  const map = new Map([[pulldown.id, pulldown]])
  const today = [entry('lat-pulldown', [[65, 6]])]

  it('flags an exercise that beats its previous estimated 1RM', () => {
    const data = appData({ '2026-09-01': [entry('lat-pulldown', [[60, 6]])] })
    const prs = sessionPrs(data, '2026-09-05', today, map)
    expect(prs).toHaveLength(1)
    expect(prs[0].prior).toBeCloseTo(72, 5)
    expect(prs[0].best).toBeCloseTo(78, 5)
  })

  it('does not call a first-ever session a record', () => {
    expect(sessionPrs(appData({}), '2026-09-05', today, map)).toEqual([])
  })
})

describe('planFromTemplate', () => {
  const data = appData({
    '2026-09-01': [entry('db-row', [[20, 10], [22, 8]])],
  })

  it('takes kg/rep from the latest session, repeating the last set to fill the count', () => {
    const plan = planFromTemplate(
      data,
      { id: 't', name: 'Kéo A', mode: 'gym', items: [{ exerciseId: 'db-row', sets: 3 }] },
      '2026-09-05',
    )
    expect(plan[0].sets).toEqual([
      { kg: 20, reps: 10 },
      { kg: 22, reps: 8 },
      { kg: 22, reps: 8 },
    ])
  })

  it('leaves blank sets for an exercise never trained', () => {
    const plan = planFromTemplate(
      data,
      { id: 't', name: 'Kéo A', mode: 'gym', items: [{ exerciseId: 'lat-pulldown', sets: 2 }] },
      '2026-09-05',
    )
    expect(plan[0].sets).toEqual([
      { kg: 0, reps: 0 },
      { kg: 0, reps: 0 },
    ])
  })
})

describe('stalledLifts', () => {
  const run = (sets: [number, number][], from = 1, end = '2026-09-30') =>
    stalledLifts(
      appData(
        Object.fromEntries(
          sets.map((s, i) => [
            `2026-09-${String(from + i * 3).padStart(2, '0')}`,
            [entry('lat-pulldown', [s])],
          ]),
        ),
      ),
      [pulldown],
      end,
    )

  it('flags a lift with three sessions in a row below or equal to its best', () => {
    const [stall] = run([[50, 8], [50, 10], [50, 10], [50, 9], [50, 10]])
    expect(stall.sessions).toBe(3)
    expect(stall.best.date).toBe('2026-09-04')
    expect(stall.set).toMatchObject({ kg: 50, reps: 10 })
  })

  it('is quiet while the lift improves, or with too little history', () => {
    expect(run([[50, 8], [50, 8], [50, 8], [50, 9]])).toEqual([])
    expect(run([[50, 10], [50, 9], [50, 9]])).toEqual([])
  })

  it('leaves out lifts not trained for four weeks', () => {
    const sets: [number, number][] = [[50, 10], [50, 9], [50, 9], [50, 9]]
    expect(run(sets)).toHaveLength(1)
    expect(run(sets, 1, '2026-10-30')).toEqual([])
  })

  it('compares with the last 90 days only', () => {
    const data = appData({
      '2026-05-01': [entry('lat-pulldown', [[80, 10]])],
      '2026-09-01': [entry('lat-pulldown', [[50, 8]])],
      '2026-09-04': [entry('lat-pulldown', [[50, 9]])],
      '2026-09-07': [entry('lat-pulldown', [[50, 10]])],
      '2026-09-10': [entry('lat-pulldown', [[50, 11]])],
    })
    expect(stalledLifts(data, [pulldown], '2026-09-12')).toEqual([])
  })
})

describe('swapOptions', () => {
  const ex = (id: string, subs: Exercise['subs'], group: Exercise['group'] = 'back'): Exercise => ({
    id,
    name: id,
    group,
    subs,
    mode: 'gym',
    gear: 'stack',
  })

  it('same muscle group only, closest match first, then the most recently trained', () => {
    const from = ex('from', ['back-mid'])
    const all = [
      from,
      ex('a-other', ['back-lower']),
      ex('b-match', ['back-mid']),
      ex('c-match-trained', ['back-mid']),
      ex('in-workout', ['back-mid']),
      ex('chest', ['chest-mid'], 'chest'),
    ]
    const data = appData({ '2026-09-01': [entry('c-match-trained', [[50, 10]])] })
    expect(
      swapOptions(data, from, all, new Set(['in-workout']), '2026-09-05').map((x) => x.id),
    ).toEqual(['c-match-trained', 'b-match', 'a-other'])
  })
})
