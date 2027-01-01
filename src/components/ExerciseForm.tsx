import { useState } from 'react'
import { useData } from '../lib/hooks'
import { dateKey } from '../lib/dates'
import { DEFAULT_KG_STEP, GEAR_LABELS, lastSetsFor, parseKg, rulesOf } from '../lib/lift'
import { LIFT_GROUPS, LIFT_GROUP_LABELS, LIFT_SUBS, SUB_LABELS } from '../lib/muscles'
import { kgInput } from '../lib/setRows'
import {
  isOverriddenSeedExercise,
  resetExercise,
  restoreExercise,
  saveExercise,
} from '../lib/storage'
import type { Exercise, LiftGear, LiftGroup, LiftMode, LiftSub } from '../lib/types'
import { DeleteExercises } from './DeleteExercises'

const GEARS: LiftGear[] = ['stack', 'db', 'smith', 'bar', 'body']

/** Tạ đơn và thanh Smith mặc định là ghi mỗi bên — đúng cách người dùng đọc số. */
const GEAR_DEFAULT_PER_SIDE: Record<LiftGear, boolean> = {
  stack: false,
  db: true,
  smith: true,
  bar: false,
  body: false,
}

/** Nấc tạ hay gặp: đĩa 1,25 mỗi bên, tạ đơn nhảy 2 kg, máy cáp nấc 5 kg. */
const STEP_PRESETS = [1.25, 2, 2.5, 5]

/** Bài thể trọng không có khái niệm "mỗi bên" — tải là chính cơ thể. */
function allowPerSide(gear: LiftGear): boolean {
  return gear !== 'body'
}

export function ExerciseForm({
  existing,
  defaultGroup,
  mode,
  onDone,
  onCancel,
  onDeleted = onCancel,
}: {
  existing?: Exercise
  defaultGroup: LiftGroup
  mode: LiftMode
  onDone: (id: string) => void
  onCancel: () => void
  /** bài vừa bị xoá khỏi app — mặc định đóng form như bấm Huỷ */
  onDeleted?: () => void
}) {
  const data = useData()
  const initialGear: LiftGear = existing?.gear ?? (mode === 'calisthenic' ? 'body' : 'stack')
  const [name, setName] = useState(existing?.name ?? '')
  const [group, setGroup] = useState<LiftGroup>(existing?.group ?? defaultGroup)
  const [subs, setSubs] = useState<LiftSub[]>(existing?.subs ?? [])
  const [gear, setGear] = useState<LiftGear>(initialGear)
  const [perSide, setPerSide] = useState(
    existing?.perSide ?? GEAR_DEFAULT_PER_SIDE[initialGear],
  )
  const [unilateral, setUnilateral] = useState(existing?.unilateral ?? false)
  const [kgStep, setKgStep] = useState(kgInput(existing?.kgStep ?? DEFAULT_KG_STEP))
  const step = parseKg(kgStep)
  const [deleting, setDeleting] = useState(false)
  const effectivePerSide = perSide && allowPerSide(gear)

  // Đổi cách tính chỉ áp dụng từ hôm nay, xem `keepOldRules` — nói trước khi bấm lưu.
  const keepsPast =
    existing !== undefined &&
    JSON.stringify(rulesOf(existing)) !==
      JSON.stringify({ gear, perSide: effectivePerSide, unilateral }) &&
    lastSetsFor(data, existing.id, dateKey()) !== undefined

  const canReset =
    existing && !existing.deleted ? isOverriddenSeedExercise(existing.id, data) : false
  // Ví dụ volume theo đúng hai cờ đang chọn — bật cả hai thì thấy ngay là nhân 4.
  const sampleVolume = 20 * (effectivePerSide ? 2 : 1) * 10 * (unilateral ? 2 : 1)

  return (
    <>
      <div className="field">
        <label htmlFor="ex-name">Tên bài</label>
        <input
          id="ex-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={mode === 'calisthenic' ? 'VD: Archer Pull-Up' : 'VD: Pendlay Row'}
          autoFocus
        />
      </div>
      <p className="dim" style={{ margin: 0 }}>
        Đặt tên tiếng Anh cho khớp chữ in trên máy và dễ tra cứu.
      </p>

      <div className="field">
        <label>Nhóm cơ</label>
        <div className="chips">
          {LIFT_GROUPS.map((g) => (
            <button
              key={g}
              className="chip"
              aria-pressed={group === g}
              onClick={() => {
                if (g !== group) setSubs([])
                setGroup(g)
              }}
            >
              {LIFT_GROUP_LABELS[g]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label>Phần cơ bài tác động</label>
        <div className="chips sub-chips">
          {LIFT_SUBS[group].map((s) => (
            <button
              key={s}
              className="chip"
              aria-pressed={subs.includes(s)}
              onClick={() =>
                setSubs((prev) =>
                  prev.includes(s)
                    ? prev.filter((x) => x !== s)
                    : LIFT_SUBS[group].filter((x) => x === s || prev.includes(x)),
                )
              }
            >
              {SUB_LABELS[s]}
            </button>
          ))}
        </div>
      </div>
      <p className="dim" style={{ margin: 0 }}>
        Chọn mọi phần bài thực sự tác động — volume của bài chia đều cho các phần đã chọn.
        Để trống nếu bài ăn đều cả nhóm.
      </p>

      <div className="field">
        <label>Dụng cụ</label>
        <div className="chips">
          {GEARS.map((g) => (
            <button
              key={g}
              className="chip"
              aria-pressed={gear === g}
              onClick={() => {
                setGear(g)
                setPerSide(GEAR_DEFAULT_PER_SIDE[g])
              }}
            >
              {GEAR_LABELS[g]}
            </button>
          ))}
        </div>
      </div>

      {allowPerSide(gear) ? (
        <>
          <button
            className="chip"
            aria-pressed={perSide}
            style={{ alignSelf: 'flex-start' }}
            onClick={() => setPerSide((v) => !v)}
          >
            Số nhập là mỗi bên / mỗi tay
          </button>
          <p className="dim" style={{ margin: 0 }}>
            {perSide
              ? 'Nhập 22 nghĩa là 22 kg mỗi bên — volume tính 44 kg mỗi rep.'
              : 'Nhập đúng con số đọc trên máy hoặc trên thanh. Không quy đổi ròng rọc — chỉ cần ghi nhất quán là so sánh được.'}
          </p>
        </>
      ) : (
        <p className="dim" style={{ margin: 0 }}>
          Bài thể trọng: ô kg là tải <b>cộng thêm</b> (đai tạ, tạ kẹp chân). Tay không thì
          để 0 — volume vẫn tính theo cân nặng cơ thể.
        </p>
      )}

      <button
        className="chip"
        aria-pressed={unilateral}
        style={{ alignSelf: 'flex-start' }}
        onClick={() => setUnilateral((v) => !v)}
      >
        Tập từng bên (lần lượt từng tay / chân)
      </button>
      <p className="dim" style={{ margin: 0 }}>
        {unilateral
          ? 'Rep ghi là của một bên — lấy bên yếu hơn, bên mạnh dừng ở đúng số đó. Volume tính cả hai bên.'
          : 'Hai bên làm cùng lúc, hoặc bài không chia bên.'}
        {allowPerSide(gear) && ` Ví dụ nhập 20 kg × 10 rep → volume ${sampleVolume} kg.`}
      </p>

      <div className="field">
        <label htmlFor="ex-step">Mỗi lần bấm − / + đổi bao nhiêu kg</label>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {STEP_PRESETS.map((v) => (
            <button
              key={v}
              className="chip"
              aria-pressed={step === v}
              onClick={() => setKgStep(kgInput(v))}
            >
              {kgInput(v)}
            </button>
          ))}
          <input
            id="ex-step"
            inputMode="decimal"
            value={kgStep}
            onChange={(e) => setKgStep(e.target.value)}
            style={{ width: 84, textAlign: 'center' }}
          />
        </div>
      </div>

      {keepsPast && (
        <p className="dim" style={{ margin: 0 }}>
          Cách tính mới áp dụng từ hôm nay. Các buổi trước giữ nguyên số kg.
        </p>
      )}

      <button
        className="btn primary full"
        disabled={!name.trim() || step <= 0}
        onClick={() => {
          const id = saveExercise({
            id: existing?.id,
            name: name.trim(),
            group,
            // luôn lưu mảng, kể cả rỗng: bản ghi đè không có `subs` bị coi là bản cũ
            subs,
            mode: existing?.mode ?? mode,
            gear,
            perSide: effectivePerSide || undefined,
            unilateral: unilateral || undefined,
            note: existing?.note,
            kgStep: step !== DEFAULT_KG_STEP ? step : undefined,
          })
          onDone(id)
        }}
      >
        {existing ? 'Lưu thay đổi' : 'Tạo bài'}
      </button>

      {canReset && existing && (
        <button
          className="btn full"
          onClick={() => {
            resetExercise(existing.id)
            onDone(existing.id)
          }}
        >
          Khôi phục tên gốc
        </button>
      )}

      <button className="btn full" onClick={onCancel}>
        Huỷ
      </button>

      {existing &&
        (existing.deleted ? (
          <button
            className="btn full"
            onClick={() => {
              restoreExercise(existing.id)
              onDone(existing.id)
            }}
          >
            Khôi phục bài đã xoá
          </button>
        ) : (
          <button className="btn danger full" onClick={() => setDeleting(true)}>
            Xoá bài này khỏi app
          </button>
        ))}

      {deleting && existing && (
        <DeleteExercises
          exercises={[existing]}
          onClose={() => setDeleting(false)}
          onDeleted={onDeleted}
        />
      )}
    </>
  )
}
