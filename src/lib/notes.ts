import { shiftDate } from './format'
import type { AppData, DayLog, LiftMode } from './types'

export interface PastNote {
  date: string
  text: string
}

/** Ghi chú cả buổi quá 30 ngày thì thôi nhắc: "đau vai" của ba tháng trước không còn đúng. */
const WORKOUT_NOTE_DAYS = 30

function latest(
  data: AppData,
  before: string,
  from: string,
  read: (day: DayLog) => string | undefined,
): PastNote | undefined {
  const date = Object.keys(data.days)
    .filter((d) => d < before && d >= from && read(data.days[d]))
    .sort()
    .at(-1)
  return date === undefined ? undefined : { date, text: read(data.days[date])! }
}

/** Ghi chú gần nhất của bài, trước `date` — "ghế số 4" thì cũ mấy cũng còn dùng. */
export const lastExerciseNote = (data: AppData, exerciseId: string, date: string) =>
  latest(data, date, '', (day) => day.exNotes?.[exerciseId])

/** Ghi chú gần nhất của một buổi cùng chế độ, trước `date`. */
export const lastWorkoutNote = (data: AppData, mode: LiftMode, date: string) =>
  latest(data, date, shiftDate(date, -WORKOUT_NOTE_DAYS), (day) => day.liftNotes?.[mode])
