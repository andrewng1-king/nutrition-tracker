import { useMemo, useState } from 'react'
import { BoardPick, ScoreNumber, useTone } from '../components/Scoreboard'
import { Stepper } from '../components/Stepper'
import { TrendChart } from '../components/TrendChart'
import {
  lastMeasure,
  measureNote,
  measures,
  type Measure,
  type MeasurePoint,
} from '../lib/body'
import { dateKey } from '../lib/dates'
import { n, shortDate, weekday } from '../lib/format'
import { useData } from '../lib/hooks'
import { parseKg } from '../lib/lift'
import { kgInput } from '../lib/setRows'
import { getDay, setDayField, setSettings } from '../lib/storage'

type Range = '30' | '90'

const RANGES: [Range, string][] = [
  ['30', '30 ngày'],
  ['90', '90 ngày'],
]

const INFO: Record<Measure, { title: string; unit: string; step: number }> = {
  waistCm: { title: 'Vòng eo', unit: 'cm', step: 0.5 },
  weightKg: { title: 'Cân nặng', unit: 'kg', step: 0.1 },
}

const asText = (v?: number) => (v === undefined ? '' : kgInput(v))
const ok = (text: string) => text.trim() === '' || parseKg(text) > 0

/** Cơ thể: vòng eo là con số chính, cân nặng đứng sau. */
export function Body() {
  const data = useData()
  const today = dateKey()
  const day = getDay(today, data)
  useTone('rest')

  const saved = { waistCm: asText(day.waistCm), weightKg: asText(day.weightKg) }
  const [text, setText] = useState(saved)
  const [range, setRange] = useState<Range>('30')

  const points = useMemo(
    () => ({
      waistCm: measures(data, 'waistCm', Number(range), today),
      weightKg: measures(data, 'weightKg', Number(range), today),
    }),
    [data, range, today],
  )

  // Vòng eo nói đúng nhất việc giảm mỡ; chưa đo eo bao giờ thì tạm lấy cân nặng.
  const hero = (['waistCm', 'weightKg'] as const).find((f) => lastMeasure(data, f))
  const heroLast = hero && lastMeasure(data, hero)

  const valid = ok(text.waistCm) && ok(text.weightKg)
  const dirty = text.waistCm !== saved.waistCm || text.weightKg !== saved.weightKg
  const measured = saved.waistCm !== '' || saved.weightKg !== ''

  const save = () => {
    const value = (s: string) => (s.trim() === '' ? undefined : parseKg(s))
    const weightKg = value(text.weightKg)
    const waistCm = value(text.waistCm)
    setDayField(today, { weightKg, waistCm })
    setText({ waistCm: asText(waistCm), weightKg: asText(weightKg) })
    // kcal đốt và volume bài thể trọng tính theo cân nặng: cập nhật luôn khi cân.
    if (weightKg) setSettings({ weightKg })
  }

  return (
    <div className="today plain">
      <section className="sb" data-tone="rest">
        {hero && heroLast ? (
          <>
            <h1 className="sb-title">{INFO[hero].title}</h1>
            <ScoreNumber value={n(heroLast.value, 1)} unit={INFO[hero].unit} />
            <p className="sb-note">{measureNote(points[hero], heroLast, INFO[hero].unit)}</p>
            <BoardPick
              label="Khoảng thời gian"
              options={RANGES}
              value={range}
              onChange={setRange}
            />
          </>
        ) : (
          <>
            <h1 className="sb-title">Số đo cơ thể</h1>
            <ScoreNumber value="0" unit="lần đo" />
            <p className="sb-note">Đo vòng eo hôm nay để lần sau có mốc mà so.</p>
          </>
        )}
      </section>

      <div className="today-body">
        <div className="log-head first">
          <h2>Số đo hôm nay</h2>
        </div>
        {(['waistCm', 'weightKg'] as const).map((f) => {
          const last = lastMeasure(data, f, today)
          // Chưa cân lần nào thì lấy số trong Cài đặt làm mốc; vòng eo thì phải gõ.
          const from = last?.value ?? (f === 'weightKg' ? data.settings.weightKg : undefined)
          return (
            <div key={f} className="measure">
              <p>
                <b>{INFO[f].title}</b>
                <span>
                  {last
                    ? `Lần trước ${n(last.value, 1)} ${INFO[f].unit}, ${shortDate(last.date)}`
                    : from
                      ? 'Đang theo Cài đặt'
                      : 'Bấm vào số để gõ'}
                </span>
              </p>
              <Stepper
                value={text[f]}
                step={INFO[f].step}
                from={from}
                unit={INFO[f].unit}
                label={INFO[f].title.toLowerCase()}
                onChange={(v) => setText((t) => ({ ...t, [f]: v }))}
              />
            </div>
          )
        })}
        {!valid && (
          <p className="ws-hint warn" role="alert">
            Số đo phải lớn hơn 0. Để trống nếu không đo.
          </p>
        )}
        <button
          className="sb-btn main measure-save"
          data-tone="rest"
          disabled={!dirty || !valid}
          onClick={save}
        >
          {measured && !dirty ? 'Đã lưu số đo hôm nay' : 'Lưu số đo'}
        </button>

        {hero && (
          <>
            <Trend field="waistCm" points={points.waistCm} note={hero !== 'waistCm'} />
            <Trend field="weightKg" points={points.weightKg} note={hero !== 'weightKg'} />
          </>
        )}

        <p className="ws-hint body-tip">
          Recomp là quá trình chậm, với body type skinny fat thường 6–12 tháng mới thấy rõ. Cân
          nặng gần như đứng yên là bình thường, không phải dấu hiệu xấu. Đo tiến bộ bằng{' '}
          <b>vòng eo</b>, ảnh chụp và mức tạ nâng được (tab <b>Bài tập</b>), đừng đo bằng cân.
        </p>
      </div>
    </div>
  )
}

/** Đường của một số đo. Chạm hoặc kéo ngang để đọc từng lần đo. */
function Trend({
  field,
  points,
  note,
}: {
  field: Measure
  points: MeasurePoint[]
  /** con số này không nằm trên bảng điểm thì nói luôn nó đổi bao nhiêu */
  note: boolean
}) {
  const { title, unit } = INFO[field]
  const [picked, setPicked] = useState<string | null>(null)
  const last = points[points.length - 1]
  const selected = points.find((p) => p.date === picked) ?? last
  const values = points.map((p) => p.value)

  return (
    <section className="trend">
      <div className="log-head">
        <h2>{title}</h2>
        {selected && (
          <span>
            {weekday(selected.date)} {shortDate(selected.date)}
            <b className="log-num">
              {n(selected.value, 1)}
              <small> {unit}</small>
            </b>
          </span>
        )}
      </div>
      {points.length > 1 ? (
        <>
          <TrendChart
            dates={points.map((p) => p.date)}
            values={values}
            selected={points.indexOf(selected)}
            onSelect={(i) => setPicked(points[i].date)}
            color="var(--tone)"
            axis={(v) => n(v, 1)}
            height={140}
            label={`${title}: ${n(Math.min(...values), 1)} đến ${n(Math.max(...values), 1)} ${unit} trong ${points.length} lần đo`}
          />
          {note && <p className="sb-sub">{measureNote(points, last, unit)}</p>}
        </>
      ) : (
        <p className="ws-hint">
          {points.length === 0
            ? 'Chưa có số đo nào trong khoảng này.'
            : 'Đo thêm một lần nữa là có đường để xem.'}
        </p>
      )}
    </section>
  )
}
