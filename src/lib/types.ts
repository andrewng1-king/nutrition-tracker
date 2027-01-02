export interface RunLog {
  distanceKm: number
  durationSec: number
  elevationM?: number
  /** kcal đốt được, ước tính từ quãng đường và cân nặng */
  burnKcal?: number
  source: 'manual' | 'file'
  fileName?: string
}

/**
 * Đi bộ dốc trên máy chạy, thường làm ngay sau buổi tạ. Ba con số đọc trên
 * màn hình máy; kcal là phần NET tính lúc lưu.
 */
export interface WalkLog {
  minutes: number
  speedKmh: number
  inclinePct: number
  burnKcal: number
}

/**
 * Nhóm cơ chính của bài. Trước đây là nhóm split (pull/push/…) — dữ liệu cũ còn
 * mang 'pull' / 'push' được quy đổi lúc đọc, xem `normalizeExercise` ở lib/muscles.ts.
 */
export type LiftGroup =
  | 'chest'
  | 'back'
  | 'shoulder'
  | 'biceps'
  | 'triceps'
  | 'forearm'
  | 'legs'
  | 'abs'

/** Nhóm phụ trong một nhóm cơ chính — tiền tố là nhóm chính. */
export type LiftSub =
  | 'chest-upper'
  | 'chest-mid'
  | 'chest-lower'
  | 'back-lat-mid'
  | 'back-lat-low'
  | 'back-mid'
  | 'back-traps'
  | 'back-lower'
  | 'shoulder-front'
  | 'shoulder-side'
  | 'shoulder-rear'
  | 'biceps-long'
  | 'biceps-short'
  | 'biceps-brachialis'
  | 'triceps-long'
  | 'triceps-lateral'
  | 'triceps-medial'
  | 'forearm-flexor'
  | 'forearm-extensor'
  | 'forearm-brachioradialis'
  | 'forearm-grip'
  | 'legs-quads'
  | 'legs-hams'
  | 'legs-glutes'
  | 'legs-calves'
  | 'abs-upper'
  | 'abs-lower'
  | 'abs-obliques'

/** Bài tạ ở phòng gym vs bài thể trọng (calisthenic) — hai sub-tab khác nhau. */
export type LiftMode = 'gym' | 'calisthenic'

/**
 * Nhãn ngày, chọn cộng dồn được. 'rest' loại trừ hai cái kia.
 * Quyết định thẻ buổi tập nào mở ở màn Hôm nay, và huy hiệu ở màn Lịch sử.
 */
export type DayType = 'run' | 'lift' | 'rest'

/**
 * Cách đọc con số kg người dùng nhập. Không dùng để quy đổi ra tải "thật" —
 * cáp và máy mỗi hãng một tỉ số ròng rọc, quy đổi chỉ tạo cảm giác chính xác giả.
 * Chỉ cần ghi nhất quán là so sánh được tiến bộ theo thời gian.
 */
export type LiftGear = 'stack' | 'db' | 'bar' | 'smith' | 'body'

export interface Exercise {
  id: string
  /** tên tiếng Anh chuẩn của bài — dễ tra cứu và khớp với tên máy ở phòng gym */
  name: string
  group: LiftGroup
  /**
   * Các phần của nhóm cơ mà bài tác động, đúng theo giải phẫu — bao nhiêu cũng
   * được. Volume của bài chia đều cho từng phần. Rỗng = không tách phần.
   */
  subs?: LiftSub[]
  mode: LiftMode
  gear: LiftGear
  /** true = số nhập là MỖI BÊN (tạ đơn mỗi tay, đĩa mỗi đầu thanh) — volume nhân đôi */
  perSide?: boolean
  /**
   * true = tập lần lượt từng tay/chân, rep ghi là của một bên (bên yếu hơn) —
   * volume nhân đôi, 1RM giữ nguyên. Độc lập với `perSide`: kg vẫn đọc như cũ.
   */
  unilateral?: boolean
  /** true for user-created exercises (editable / deletable) */
  custom?: boolean
  note?: string
  /**
   * Người dùng đã xoá bài khỏi app: không hiện ở danh sách, lúc chọn bài, buổi mẫu
   * hay gợi ý nữa. Vẫn giữ bản ghi vì buổi tập cũ chỉ lưu id — mất bản ghi là mất
   * tên, volume và kỷ lục của mọi buổi từng tập bài đó.
   */
  deleted?: boolean
  /** bước nhảy của nút −/+ ở ô kg; không có thì 2,5 — máy nấc 5 kg thì đặt 5 */
  kgStep?: number
}

/** Một nấc giảm tạ của dropset: làm liền ngay sau set chính, không nghỉ. */
export interface LiftDrop {
  reps: number
  kg: number
}

export interface LiftSet {
  reps: number
  /** đúng con số người dùng đọc trên tạ/máy — xem `Exercise.perSide` */
  kg: number
  /**
   * Dropset: các nấc sau set chính. Cả chuỗi vẫn tính là MỘT set. Volume cộng mọi
   * nấc, còn top set / 1RM chỉ đọc set chính — nấc sau làm lúc cơ đã mỏi, đưa vào
   * sẽ kéo ước tính sức nâng xuống.
   */
  drops?: LiftDrop[]
}

/** Phần thiết lập của bài quyết định volume: kg và rep ghi được đọc thế nào. */
export type LiftRules = { gear: LiftGear; perSide: boolean; unilateral: boolean }

export interface LiftEntry {
  id: string
  exerciseId: string
  sets: LiftSet[]
  ts: number
  /**
   * Cách tính của bài LÚC TẬP. Chỉ được ghi khi người dùng đổi thiết lập của bài sau
   * đó, để tổng tạ của buổi cũ không đổi theo. Không có = vẫn tính như bài hiện tại.
   */
  rules?: LiftRules
  /** cân nặng lúc tập, cho bài thể trọng — cân lại sau này không đổi volume buổi cũ */
  bodyKg?: number
}

export interface DayLog {
  /** YYYY-MM-DD, local time */
  date: string
  /**
   * Log bữa ăn của bản cũ. App không đọc nữa nhưng vẫn giữ nguyên để không xoá mất
   * dữ liệu, và luôn ghi mảng này để máy còn chạy bản cũ đồng bộ về không bị lỗi.
   */
  entries: unknown[]
  /** overrides the weekday default (T3 + CN are run days) — thay bằng `dayTypes` */
  isRunDay?: boolean
  /** nhãn ngày người dùng tự chọn; không có thì suy ra từ lịch tuần + log thực tế */
  dayTypes?: DayType[]
  run?: RunLog
  /** đi bộ dốc sau buổi tạ */
  walk?: WalkLog
  /**
   * Ngày chạy có kèm calisthenic — "Turbo". Thuần nhãn hiển thị.
   * Tắt nhãn `run` thì cờ này bị xoá theo.
   */
  turbo?: boolean
  /** buổi tạ / calisthenic trong ngày */
  lifts?: LiftEntry[]
  /**
   * Kế hoạch buổi tập: bài và set mục tiêu lấy từ lần trước hoặc buổi mẫu. Nằm
   * riêng khỏi `lifts` — set chỉ vào log khi được tick, nên bỏ bài giữa chừng
   * không làm sai volume hay PR.
   */
  plan?: PlanItem[]
  /**
   * Chế độ đã bấm "Hoàn thành buổi tập" trong ngày — buổi đó khoá, bấm vào chỉ
   * xem tổng kết. Ngày đã qua thì tự coi là chốt, không cần cờ này.
   */
  liftDone?: LiftMode[]
  /** nhãn split của bản cũ (pull/push/…) — không dùng nữa, nhãn buổi suy từ bài đã tập */
  liftGroup?: string
  weightKg?: number
  waistCm?: number
  note?: string
  /** ghi chú của cả buổi, theo chế độ: "đau vai phải" */
  liftNotes?: Partial<Record<LiftMode, string>>
  /** exerciseId -> ghi chú của bài trong buổi này: "ghế số 4". Lần tập sau hiện lại. */
  exNotes?: Record<string, string>
}

export interface PlanItem {
  exerciseId: string
  /** set mục tiêu, chép lúc lập kế hoạch */
  sets: LiftSet[]
}

/**
 * Buổi tập mẫu có tên. Chỉ giữ bài và số set — kg/rep lấy lại từ lần tập gần
 * nhất mỗi khi dùng, nên mẫu không bao giờ cũ đi khi đã lên tạ.
 */
export interface WorkoutTemplate {
  id: string
  name: string
  mode: LiftMode
  /** nhãn split của bản cũ — không dùng nữa */
  group?: string
  items: { exerciseId: string; sets: number }[]
}

export interface Settings {
  /** dùng để ước tính kcal đốt và volume bài thể trọng */
  weightKg: number
  runDayWeekdays: number[]
  /** số buổi muốn tập mỗi tuần — màn Hôm nay đếm theo số này */
  weeklyGoal: number
  /** link playlist tập dán từ bản trước; tab Spotify xếp nó lên đầu lưới */
  playlist?: string
  /** mã playlist ở ô lớn của tab Spotify: thường là playlist chỉ có một bài */
  songPlaylist?: string
  /** mã playlist theo thứ tự tự xếp; không có = theo Spotify, playlist tập lên đầu */
  playlistOrder?: string[]
  /** Client ID (công khai) của app Spotify tự đăng ký; token thì nằm riêng, xem lib/spotify.ts */
  spotifyClientId?: string
}

/**
 * Dữ liệu ăn uống của bản cũ. App không còn đọc hay sửa, chỉ mang theo nguyên vẹn
 * qua lưu máy / backup / đồng bộ: dòng `app_state` trên Supabase được ghi đè cả
 * cục, bỏ các trường này đi là xoá mất dữ liệu cũ của người dùng.
 */
export interface LegacyFoodData {
  customFoods: { id: string }[]
  templates: { id: string }[]
  lastAmounts: Record<string, number>
  lastCosts: Record<string, number>
  recent: Record<string, number>
}

export interface AppData extends LegacyFoodData {
  version: number
  settings: Settings
  /** bài tập tự thêm, hoặc bản ghi đè tên/thiết lập của bài có sẵn */
  customExercises: Exercise[]
  days: Record<string, DayLog>
  workoutTemplates: WorkoutTemplate[]
  /** exerciseId -> giây nghỉ giữa set, nhớ theo lần chỉnh −/+ gần nhất của bài đó */
  restSec: Record<string, number>
}
