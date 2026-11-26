import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { FiActivity, FiArrowLeft, FiArrowRight, FiCamera, FiCheck, FiChevronLeft, FiChevronRight, FiTarget, FiUser } from 'react-icons/fi'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { API, useAuth } from '../../auth'
import { convertBodyMeasurement, convertMeasurementFields, convertWeight, monthDate, BodyUnit, WeightUnit } from './measurements'
import progressPhotosGuideUrl from '../../../design-reference/manufit-progress-photos-guide.html?url'
import './monthly-progress.css'

type PhotoView = 'front' | 'side' | 'back'
type MeasurementKey = 'weight' | 'waist' | 'chest' | 'hips' | 'arms' | 'thighs' | 'calf' | 'neck'
type MonthlyRecord = {
  date: string
  weight: number
  weight_unit: WeightUnit
  waist: number
  waist_unit: BodyUnit
  chest: number | null
  hips: number | null
  arms: number | null
  thighs: number | null
  calf: number | null
  neck: number | null
  photos: { label: string; file_ref: string }[]
}
type PrivatePhotoView = { date: string; viewType: PhotoView; latestId: number }
type FormValues = Record<MeasurementKey, string> & { weightUnit: WeightUnit; bodyUnit: BodyUnit }
type FieldDefinition = { key: MeasurementKey; label: string; unit: 'weight' | 'body'; required?: boolean }

const photoViews: PhotoView[] = ['front', 'side', 'back']
const photoLabels: Record<PhotoView, string> = { front: 'Front', side: 'Side', back: 'Back' }
const measurementFields: FieldDefinition[] = [
  { key: 'weight', label: 'Weight', unit: 'weight', required: true },
  { key: 'waist', label: 'Waist', unit: 'body', required: true },
  { key: 'chest', label: 'Chest', unit: 'body' },
  { key: 'hips', label: 'Hip', unit: 'body' },
  { key: 'arms', label: 'Upper Arm', unit: 'body' },
  { key: 'thighs', label: 'Thigh', unit: 'body' },
  { key: 'calf', label: 'Calf', unit: 'body' },
  { key: 'neck', label: 'Neck', unit: 'body' },
]
const instructionItems = [
  ['Weight', 'Use the same weighing scale, preferably in the morning after using the toilet and before breakfast.'],
  ['Waist', 'Measure around your abdomen, midway between the lowest rib and the top of your hip bone.'],
  ['Chest', 'Measure around the fullest part of your chest, keeping the tape level.'],
  ['Hip', 'Measure the widest circumference around your hips.'],
  ['Upper arm', 'Measure midway between your shoulder and elbow with your arm relaxed.'],
  ['Thigh', 'Measure around the same marked midpoint of your thigh each month.'],
  ['Calf', 'Measure around the widest part of your calf.'],
  ['Neck', 'Measure just below the larynx, keeping the tape comfortably level.'],
]

const getToday = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const emptyValues = (): FormValues => ({
  weight: '', waist: '', chest: '', hips: '', arms: '', thighs: '', calf: '', neck: '',
  weightUnit: 'kg', bodyUnit: 'cm',
})

const authHeaders = (contentType?: string) => {
  const headers: Record<string, string> = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}` }
  if (contentType) headers['Content-Type'] = contentType
  return headers
}

async function responseError(response: Response, fallback: string) {
  try {
    const body = await response.json() as { error?: string }
    return body.error || fallback
  } catch {
    return fallback
  }
}

function recordToForm(record: MonthlyRecord): FormValues {
  return {
    weight: String(record.weight),
    waist: String(record.waist),
    chest: record.chest == null ? '' : String(record.chest),
    hips: record.hips == null ? '' : String(record.hips),
    arms: record.arms == null ? '' : String(record.arms),
    thighs: record.thighs == null ? '' : String(record.thighs),
    calf: record.calf == null ? '' : String(record.calf),
    neck: record.neck == null ? '' : String(record.neck),
    weightUnit: record.weight_unit,
    bodyUnit: record.waist_unit,
  }
}

function MonthlyProgress() {
  const { getDashboard, logout } = useAuth()
  const [date, setDate] = useState(getToday)
  const [form, setForm] = useState<FormValues>(emptyValues)
  const [records, setRecords] = useState<MonthlyRecord[]>([])
  const [photoViewsByDate, setPhotoViewsByDate] = useState<Record<string, PhotoView[]>>({})
  const [remotePreviews, setRemotePreviews] = useState<Partial<Record<PhotoView, string>>>({})
  const [localPreviews, setLocalPreviews] = useState<Partial<Record<PhotoView, string>>>({})
  const [pendingPhotos, setPendingPhotos] = useState<Partial<Record<PhotoView, File>>>({})
  const [clientName, setClientName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [message, setMessage] = useState('')
  const localPreviewUrls = useRef<Partial<Record<PhotoView, string>>>({})
  const remotePreviewUrls = useRef<string[]>([])

  useEffect(() => {
    let active = true
    async function loadProgress() {
      try {
        const [dashboard, photosResponse] = await Promise.all([
          getDashboard(),
          fetch(`${API}/monthly/photos`, { headers: authHeaders() }),
        ])
        if (!photosResponse.ok) throw new Error(await responseError(photosResponse, 'Unable to load progress photos.'))
        const privatePhotos = await photosResponse.json() as PrivatePhotoView[]
        if (!active) return
        setRecords((dashboard.monthly as MonthlyRecord[]).slice().sort((first, second) => second.date.localeCompare(first.date)))
        setClientName(dashboard.profile?.name?.trim() ?? '')
        setPhotoViewsByDate(privatePhotos.reduce<Record<string, PhotoView[]>>((byDate, photo) => {
          if (!photoViews.includes(photo.viewType)) return byDate
          const current = byDate[photo.date] ?? []
          if (!current.includes(photo.viewType)) byDate[photo.date] = [...current, photo.viewType]
          return byDate
        }, {}))
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load monthly progress.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadProgress()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const existing = records.find((record) => record.date === date)
    setForm(existing ? recordToForm(existing) : emptyValues())
    setPendingPhotos({})
  }, [date, records])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    async function loadPreviews() {
      const views = photoViewsByDate[date] ?? []
      try {
        const loaded = await Promise.all(views.map(async (view) => {
          const response = await fetch(`${API}/monthly/${date}/photos/${view}`, {
            headers: authHeaders(), signal: controller.signal,
          })
          if (!response.ok) throw new Error(await responseError(response, `Unable to load ${photoLabels[view].toLowerCase()} progress photo.`))
          return [view, URL.createObjectURL(await response.blob())] as const
        }))
        if (!active) {
          loaded.forEach(([, url]) => URL.revokeObjectURL(url))
          return
        }
        const previews: Partial<Record<PhotoView, string>> = {}
        loaded.forEach(([view, url]) => { previews[view] = url })
        remotePreviewUrls.current = loaded.map(([, url]) => url)
        setRemotePreviews(previews)
        setPhotoError('')
      } catch (reason) {
        if (active && !(reason instanceof DOMException && reason.name === 'AbortError')) {
          setPhotoError(reason instanceof Error ? reason.message : 'Unable to load progress photos.')
        }
      }
    }
    void loadPreviews()
    return () => {
      active = false
      controller.abort()
      remotePreviewUrls.current.forEach((url) => URL.revokeObjectURL(url))
      remotePreviewUrls.current = []
    }
  }, [date, photoViewsByDate])

  useEffect(() => () => {
    Object.values(localPreviewUrls.current).forEach((url) => { if (url) URL.revokeObjectURL(url) })
  }, [])

  const updateField = (field: MeasurementKey, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setMessage('')
    setSaveError('')
  }

  const changeWeightUnit = (unit: WeightUnit) => {
    setForm((current) => ({
      ...current,
      weight: current.weight ? String(convertWeight(Number(current.weight), current.weightUnit, unit)) : '',
      weightUnit: unit,
    }))
    setMessage('')
    setSaveError('')
  }

  const changeBodyUnit = (unit: BodyUnit) => {
    setForm((current) => ({
      ...current,
      ...convertMeasurementFields({
        waist: current.waist, chest: current.chest, hips: current.hips, arms: current.arms,
        thighs: current.thighs, calf: current.calf, neck: current.neck,
      }, current.bodyUnit, unit),
      bodyUnit: unit,
    }))
    setMessage('')
    setSaveError('')
  }

  const changeDate = (nextDate: string) => {
    if (!nextDate || nextDate === date) return
    Object.values(localPreviewUrls.current).forEach((url) => { if (url) URL.revokeObjectURL(url) })
    localPreviewUrls.current = {}
    setLocalPreviews({})
    setRemotePreviews({})
    setPendingPhotos({})
    setPhotoError('')
    setSaveError('')
    setMessage('')
    setDate(nextDate)
  }

  const updatePhoto = (view: PhotoView, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError('Each progress photo must be 8 MB or smaller.')
      return
    }
    const previousUrl = localPreviewUrls.current[view]
    if (previousUrl) URL.revokeObjectURL(previousUrl)
    const previewUrl = URL.createObjectURL(file)
    localPreviewUrls.current[view] = previewUrl
    setLocalPreviews((current) => ({ ...current, [view]: previewUrl }))
    setPendingPhotos((current) => ({ ...current, [view]: file }))
    setPhotoError('')
    setSaveError('')
    setMessage('')
  }

  const previousRecord = useMemo(() => records
    .filter((record) => record.date < date)
    .sort((first, second) => second.date.localeCompare(first.date))[0], [records, date])

  const measurementChange = (field: MeasurementKey) => {
    const currentValue = Number(form[field])
    const previousValue = previousRecord?.[field]
    if (!previousRecord || !form[field] || previousValue == null || !Number.isFinite(currentValue)) return null
    const convertedPrevious = field === 'weight'
      ? convertWeight(previousValue, previousRecord.weight_unit, form.weightUnit)
      : convertBodyMeasurement(previousValue, previousRecord.waist_unit, form.bodyUnit)
    return currentValue - convertedPrevious
  }

  const chartData = useMemo(() => records.slice().reverse().map((record) => ({
    date: new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(new Date(`${record.date}T00:00:00`)),
    weight: convertWeight(record.weight, record.weight_unit, form.weightUnit),
    waist: convertBodyMeasurement(record.waist, record.waist_unit, form.bodyUnit),
  })), [records, form.weightUnit, form.bodyUnit])

  const saveEntry = async () => {
    const requiredValid = [form.weight, form.waist].every((value) => Number.isFinite(Number(value)) && Number(value) > 0)
    const optionalValues = [form.chest, form.hips, form.arms, form.thighs, form.calf, form.neck]
    if (!requiredValid || optionalValues.some((value) => value !== '' && (!Number.isFinite(Number(value)) || Number(value) <= 0))) {
      setSaveError('Enter positive values for Weight and Waist, and for any optional measurements you use.')
      return
    }

    setSaving(true)
    setSaveError('')
    setMessage('')
    let measurementsSaved = false
    try {
      const payload = {
        weight: Number(form.weight),
        weightUnit: form.weightUnit,
        waist: Number(form.waist),
        waistUnit: form.bodyUnit,
        chest: form.chest ? Number(form.chest) : null,
        hips: form.hips ? Number(form.hips) : null,
        arms: form.arms ? Number(form.arms) : null,
        thighs: form.thighs ? Number(form.thighs) : null,
        calf: form.calf ? Number(form.calf) : null,
        neck: form.neck ? Number(form.neck) : null,
      }
      const saveResponse = await fetch(`${API}/monthly/${date}`, {
        method: 'PUT',
        headers: authHeaders('application/json'),
        body: JSON.stringify(payload),
      })
      if (!saveResponse.ok) throw new Error(await responseError(saveResponse, 'Unable to save monthly measurements.'))
      measurementsSaved = true

      const uploadedViews: PhotoView[] = []
      for (const view of photoViews) {
        const file = pendingPhotos[view]
        if (!file) continue
        const uploadResponse = await fetch(`${API}/monthly/${date}/photos/${view}`, {
          method: 'PUT',
          headers: authHeaders(file.type),
          body: file,
        })
        if (!uploadResponse.ok) throw new Error(await responseError(uploadResponse, `Unable to save the ${photoLabels[view].toLowerCase()} progress photo.`))
        uploadedViews.push(view)
      }

      const record: MonthlyRecord = {
        date,
        weight: payload.weight,
        weight_unit: payload.weightUnit,
        waist: payload.waist,
        waist_unit: payload.waistUnit,
        chest: payload.chest,
        hips: payload.hips,
        arms: payload.arms,
        thighs: payload.thighs,
        calf: payload.calf,
        neck: payload.neck,
        photos: records.find((item) => item.date === date)?.photos ?? [],
      }
      setRecords((current) => [record, ...current.filter((item) => item.date !== date)].sort((first, second) => second.date.localeCompare(first.date)))
      if (uploadedViews.length) {
        setPhotoViewsByDate((current) => ({
          ...current,
          [date]: [...new Set([...(current[date] ?? []), ...uploadedViews])],
        }))
        setPendingPhotos((current) => {
          const remaining = { ...current }
          uploadedViews.forEach((view) => { delete remaining[view] })
          return remaining
        })
      }
      setMessage('Monthly progress saved.')
    } catch (reason) {
      const errorMessage = reason instanceof Error ? reason.message : 'Unable to save monthly progress.'
      setSaveError(measurementsSaved ? `Measurements saved, but ${errorMessage.toLowerCase()}` : errorMessage)
    } finally {
      setSaving(false)
    }
  }

  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(`${date}T00:00:00`))

  return <main className="tracker-page monthly-client-page">
    <header className="monthly-client-header">
      <a className="monthly-client-brand" href="/daily-checkin"><img src="/client-checkin-logo.png" alt="" /><span><strong>ManuFit</strong><small>Better Habits. A Healthier You.</small></span></a>
      <div className="monthly-client-account"><span className="monthly-client-avatar"><FiUser /></span><span>{clientName || 'Your client account'}</span><button type="button" onClick={() => { logout(); window.location.assign('/') }}>Sign out</button></div>
    </header>
    <div className="monthly-client-content">
      <div className="monthly-page-heading">
        <div><p className="monthly-page-eyebrow"><FiActivity /> YOUR PROGRESS</p><h1>Monthly Progress</h1><p>Record your measurements and track your progress over time.</p></div>
        <div className="monthly-page-actions">
          <a className="monthly-guide-button" href={progressPhotosGuideUrl} target="_blank" rel="noreferrer"><FiCamera /> Progress Photos Guide <FiArrowRight /></a>
          <div className="monthly-month-picker" aria-label="Select month">
            <button type="button" aria-label="Previous month" disabled={saving} onClick={() => changeDate(monthDate(date, -1))}><FiChevronLeft /></button>
            <span>{monthLabel}</span>
            <button type="button" aria-label="Next month" disabled={saving} onClick={() => changeDate(monthDate(date, 1))}><FiChevronRight /></button>
          </div>
        </div>
      </div>
      {loading && <p className="monthly-status" role="status">Loading your measurements...</p>}
      {error && <p className="monthly-error" role="alert">{error}</p>}
      {photoError && <p className="monthly-error" role="alert">{photoError}</p>}
      {saveError && <p className="monthly-error" role="alert">{saveError}</p>}

      <section className="monthly-unit-panel" aria-labelledby="monthly-units-title">
        <div className="monthly-section-heading"><span className="monthly-section-icon"><FiTarget /></span><div><h2 id="monthly-units-title">Measurement Units</h2><p>Choose your preferred units. You can change them anytime.</p></div></div>
        <div className="monthly-unit-grid">
          <fieldset className="monthly-unit-box" disabled={loading || saving}><legend><FiActivity /> Weight Unit</legend><div className="monthly-segment-control">
            {(['kg', 'lb'] as const).map((unit) => <button key={unit} type="button" aria-pressed={form.weightUnit === unit} className={form.weightUnit === unit ? 'active' : ''} onClick={() => changeWeightUnit(unit)}>{unit === 'kg' ? 'Kilograms (kg)' : 'Pounds (lb)'}</button>)}
          </div></fieldset>
          <fieldset className="monthly-unit-box" disabled={loading || saving}><legend><FiTarget /> Body Measurement Unit</legend><div className="monthly-segment-control">
            {(['cm', 'in'] as const).map((unit) => <button key={unit} type="button" aria-pressed={form.bodyUnit === unit} className={form.bodyUnit === unit ? 'active' : ''} onClick={() => changeBodyUnit(unit)}>{unit === 'cm' ? 'Centimetres (cm)' : 'Inches (in)'}</button>)}
          </div></fieldset>
        </div>
      </section>

      <section className="monthly-measurements-panel" aria-labelledby="monthly-measurements-title">
        <div className="monthly-section-heading"><span className="monthly-section-icon blue"><FiActivity /></span><div><h2 id="monthly-measurements-title">Body Measurements</h2><p>Measure consistently for a clearer picture of your progress.</p></div><span className="monthly-required-note">Weight and Waist are required.</span></div>
        <label className="monthly-record-date">Record date<input type="date" disabled={loading || saving} value={date} onChange={(event) => changeDate(event.target.value)} /></label>
        <div className="monthly-measurement-grid">
          {measurementFields.map((field) => {
            const unit = field.unit === 'weight' ? form.weightUnit : form.bodyUnit
            const change = measurementChange(field.key)
            return <label className={`monthly-measurement-field ${field.required ? 'required' : ''}`} key={field.key}>
              <span className="monthly-measurement-label"><span>{field.label} <small>({unit})</small>{field.required && <b> *</b>}</span>{field.required && <em>Required</em>}</span>
              <input type="number" min="0.1" step="0.1" inputMode="decimal" disabled={loading || saving} value={form[field.key]} onChange={(event) => updateField(field.key, event.target.value)} aria-label={`${field.label} in ${unit}`} />
              {change !== null && <small className={`monthly-measurement-change ${change < 0 ? 'down' : change > 0 ? 'up' : ''}`}>{change > 0 ? '+' : ''}{change.toFixed(1)} {unit} since previous entry</small>}
            </label>
          })}
        </div>
      </section>

      <details className="monthly-instructions-panel" open>
        <summary><span className="monthly-section-icon"><FiTarget /></span><span><strong>How to Take Your Measurements</strong><small>Simple steps for more consistent comparisons.</small></span></summary>
        <div className="monthly-instructions-content">
          <div className="monthly-general-guidelines"><h3>General Guidelines</h3><ul><li>Use a flexible measuring tape.</li><li>Measure in a relaxed, upright posture.</li><li>Keep the tape snug, not too tight.</li><li>Measure at the same time each month, such as in the morning before breakfast.</li><li>Use the same technique each time for accurate comparison.</li></ul></div>
          <div className="monthly-instruction-grid">{instructionItems.map(([label, instruction]) => <article key={label}><FiCheck /><div><h3>{label}</h3><p>{instruction}</p></div></article>)}</div>
        </div>
      </details>

      <section className="monthly-photos-panel" aria-labelledby="monthly-photos-title">
        <div className="monthly-section-heading"><span className="monthly-section-icon"><FiCamera /></span><div><h2 id="monthly-photos-title">Progress Photos</h2><p>Optional. Photos are kept private and can only be loaded with your account.</p></div></div>
        <div className="monthly-photo-grid">{photoViews.map((view) => {
          const preview = localPreviews[view] || remotePreviews[view]
          return <label className="monthly-photo-card" key={view}>
            <span className="monthly-photo-caption">{photoLabels[view]} View</span>
            <span className="monthly-photo-upload">{preview ? <img src={preview} alt={`${photoLabels[view]} progress preview`} /> : <><FiCamera /><span>Choose a {photoLabels[view].toLowerCase()} photo</span></>}<small>JPEG, PNG or WebP · up to 8 MB</small></span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading || saving} onChange={(event) => updatePhoto(view, event)} />
          </label>
        })}</div>
      </section>

      <button className="monthly-save-button" type="button" disabled={loading || saving || Boolean(error)} onClick={saveEntry}>{saving ? 'Saving...' : 'Save Monthly Progress'} <FiArrowRight /></button>
      {message && <p className="monthly-save-success" role="status">{message}</p>}
      <section className="monthly-history-panel" aria-labelledby="monthly-history-title">
        <div className="monthly-section-heading"><span className="monthly-section-icon"><FiActivity /></span><div><h2 id="monthly-history-title">Progress History</h2><p>Your saved measurements and photo check-ins.</p></div><span className="monthly-record-count">{records.length} {records.length === 1 ? 'entry' : 'entries'}</span></div>
        {records.length === 0 && !loading ? <p className="monthly-empty">Your saved monthly progress will appear here.</p> : <div className="monthly-history-table-wrap"><table><thead><tr><th>Date</th><th>Weight</th><th>Change</th><th>Waist</th><th>Other measurements</th><th>Photos</th><th>Action</th></tr></thead><tbody>{records.map((record, index) => {
          const previous = records[index + 1]
          const weightChange = previous ? record.weight - convertWeight(previous.weight, previous.weight_unit, record.weight_unit) : null
          const photoCount = (photoViewsByDate[record.date] ?? []).length
          return <tr key={record.date}><td>{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${record.date}T00:00:00`))}</td><td>{record.weight.toFixed(1)} {record.weight_unit}</td><td>{weightChange === null ? '—' : `${weightChange > 0 ? '+' : ''}${weightChange.toFixed(1)} ${record.weight_unit}`}</td><td>{record.waist.toFixed(1)} {record.waist_unit}</td><td>{[
            record.chest != null && `Chest ${record.chest} ${record.waist_unit}`,
            record.hips != null && `Hip ${record.hips} ${record.waist_unit}`,
            record.arms != null && `Arm ${record.arms} ${record.waist_unit}`,
            record.thighs != null && `Thigh ${record.thighs} ${record.waist_unit}`,
            record.calf != null && `Calf ${record.calf} ${record.waist_unit}`,
            record.neck != null && `Neck ${record.neck} ${record.waist_unit}`,
          ].filter(Boolean).join(' · ') || '—'}</td><td>{photoCount ? `${photoCount} of 3 views` : '—'}</td><td><button className="monthly-edit-button" type="button" onClick={() => { changeDate(record.date); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button></td></tr>
        })}</tbody></table></div>}
      </section>
      {records.length > 1 && <section className="monthly-history-panel monthly-trend-panel" aria-labelledby="monthly-trend-title"><div className="monthly-section-heading"><span className="monthly-section-icon"><FiActivity /></span><div><h2 id="monthly-trend-title">Measurement Trend</h2><p>Historical values are converted to your selected units.</p></div></div><div className="monthly-chart"><ResponsiveContainer width="100%" height={280}><LineChart data={chartData}><CartesianGrid stroke="#e4e9f2" strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis /><Tooltip /><Legend /><Line type="monotone" dataKey="weight" name={`Weight (${form.weightUnit})`} stroke="#e26f45" strokeWidth={3} dot={{ r: 4 }} /><Line type="monotone" dataKey="waist" name={`Waist (${form.bodyUnit})`} stroke="#7656a8" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div></section>}
      <a className="monthly-back-link" href="/daily-checkin"><FiArrowLeft /> Back to Daily Check-in</a>
    </div>
  </main>
}

export default MonthlyProgress
