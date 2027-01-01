import { parseDateKey } from './dates'
import type { DayLog, DayType, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  weightKg: 60,
  runDayWeekdays: [2, 0], // Thứ 3 (getDay()===2) và Chủ nhật (0)
  weeklyGoal: 6,
}

/**
 * Nhãn ngày. Người dùng chọn tay thì lấy đúng lựa chọn đó; chưa chọn thì suy ra:
 * chạy bộ theo lịch tuần (T3 + CN), tạ khi trong ngày đã có log bài tập.
 */
export function dayTypesFor(
  dateStr: string,
  settings: Settings,
  day?: DayLog,
): DayType[] {
  const raw = rawDayTypes(dateStr, settings, day)
  // Turbo đã là buổi thể trọng của ngày chạy, và ngày Turbo thì không xếp thêm
  // buổi tạ phòng gym. Lọc ở đây để dữ liệu cũ (hoặc dữ liệu mẫu) từng ghi cả
  // hai nhãn vẫn đọc ra đúng một trạng thái.
  return day?.turbo ? raw.filter((t) => t !== 'lift') : raw
}

function rawDayTypes(dateStr: string, settings: Settings, day?: DayLog): DayType[] {
  if (day?.dayTypes) return day.dayTypes

  const out: DayType[] = []
  const runByCalendar = settings.runDayWeekdays.includes(parseDateKey(dateStr).getDay())
  if (day?.isRunDay ?? runByCalendar) out.push('run')
  if ((day?.lifts?.length ?? 0) > 0) out.push('lift')
  return out
}
