import { ReactNode, useEffect, useState } from 'react'
import { FiActivity, FiArrowRight, FiBarChart2, FiCalendar, FiCheck, FiCoffee, FiFrown, FiLogOut, FiMeh, FiMoon, FiSmile, FiSun, FiTarget, FiWind, FiZap } from 'react-icons/fi'
import { API, useAuth } from '../../auth'
import './daily-checkin.css'

type DailyRecord = { date: string; food: string; sleep: string; training: string; stress: string; energy?: number | null }
type Values = { food: string; sleep: string; training: string; stress: string; energy: string }
type Option = { label: string; value: string; icon?: ReactNode }

const emptyValues: Values = { food: '', sleep: '', training: '', stress: '', energy: '' }
const sleepOptions = [
  { label: '< 5 hrs', value: '4.5' }, { label: '5–6 hrs', value: '5.5' },
  { label: '6–7 hrs', value: '6.5' }, { label: '7–8 hrs', value: '7.5' },
  { label: '8–9 hrs', value: '8.5' }, { label: '> 9 hrs', value: '9.5' },
]
const foodOptions: Option[] = [
  { label: 'Good', value: 'Good', icon: <FiSmile /> },
  { label: 'Average', value: 'Partly', icon: <FiMeh /> },
  { label: 'Bad', value: 'Poor', icon: <FiFrown /> },
]
const workoutOptions = [{ label: 'Yes', value: 'Completed' }, { label: 'No', value: 'Not completed' }, { label: 'Rest Day', value: 'Rest day' }]
const stressOptions: Option[] = [
  { label: 'Helped me focus', value: 'Low', icon: <FiTarget /> },
  { label: 'Manageable', value: 'Moderate', icon: <FiSmile /> },
  { label: 'Made things harder', value: 'High', icon: <FiMeh /> },
  { label: 'Overwhelming', value: 'Very High', icon: <FiFrown /> },
]
const energyOptions = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'].map((label, index) => ({ label, value: String(index + 1) }))
const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function sleepIndex(value: string) {
  if (!value || !Number.isFinite(Number(value))) return -1
  const hours = Number(value)
  return hours < 5 ? 0 : hours < 6 ? 1 : hours < 7 ? 2 : hours < 8 ? 3 : hours <= 9 ? 4 : 5
}

function savedValues(record: DailyRecord): Values {
  const food = record.food.toLowerCase()
  const training = record.training.toLowerCase()
  const stress = record.stress.toLowerCase()
  return {
    food: food === 'good' ? 'Good' : food === 'partly' || food === 'average' ? 'Partly' : food === 'poor' || food === 'bad' ? 'Poor' : record.food,
    sleep: String(record.sleep).match(/\d+(?:\.\d+)?/)?.[0] ?? '',
    training: training === 'completed' || training === 'yes' ? 'Completed' : training === 'not completed' || training === 'no' ? 'Not completed' : training === 'rest day' ? 'Rest day' : record.training,
    stress: stress === 'low' ? 'Low' : stress === 'medium' || stress === 'moderate' ? 'Moderate' : stress === 'high' ? 'High' : stress === 'very high' ? 'Very High' : record.stress,
    energy: record.energy == null ? '' : String(record.energy),
  }
}

function OptionGrid({ label, options, value, onChange, selectedIndex }: { label: string; options: Option[]; value: string; onChange: (value: string) => void; selectedIndex?: number }) {
  return <div className={`client-options ${label.toLowerCase()}`} role="group" aria-label={label}>
    {options.map((option, index) => {
      const selected = selectedIndex === undefined ? value === option.value : selectedIndex === index
      return <button type="button" className={selected ? 'selected' : ''} aria-pressed={selected} key={option.value} onClick={() => onChange(option.value)}>
        {option.icon && <span className="client-option-icon">{option.icon}</span>}
        {label === 'Energy' && <strong>{option.value}</strong>}
        <span>{option.label}</span>
        {selected && <span className="client-option-check"><FiCheck /></span>}
      </button>
    })}
  </div>
}

function Heading({ icon, title, question }: { icon: ReactNode; title: string; question: string }) {
  return <div className="client-card-heading"><span className="client-card-icon">{icon}</span><div><h2>{title}</h2><p>{question}</p></div></div>
}

export default function ClientDailyCheckIn() {
  const { getDashboard, logout } = useAuth()
  const [date, setDate] = useState(today)
  const [records, setRecords] = useState<DailyRecord[]>([])
  const [name, setName] = useState('')
  const [values, setValues] = useState<Values>(emptyValues)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getDashboard().then((dashboard) => {
      if (!active) return
      setRecords(dashboard.daily as DailyRecord[])
      setName(dashboard.profile?.name?.trim() ?? '')
    }).catch(() => { if (active) setError('Unable to load your check-ins. Please reload the page and try again.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const record = records.find((item) => item.date === date)
    setValues(record ? savedValues(record) : emptyValues)
  }, [date, records])

  const change = (key: keyof Values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }))
    setMessage('')
  }
  const totalMinutes = values.sleep ? Math.round(Number(values.sleep) * 60) : 0
  const setSleepPart = (hours: number, minutes: number) => change('sleep', String((hours * 60 + minutes) / 60))
  const complete = Object.values(values).every(Boolean)
  const save = async () => {
    if (!complete || saving || loading || error) return
    setSaving(true)
    setMessage('')
    let submitted = false
    try {
      const response = await fetch(`${API}/daily/${date}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, energy: Number(values.energy) }),
      })
      if (!response.ok) throw new Error('Save failed')
      submitted = true
      const dashboard = await getDashboard()
      const saved = (dashboard.daily as DailyRecord[]).find((record) => record.date === date)
      if (!saved || saved.energy !== Number(values.energy)) throw new Error('Energy could not be verified')
      setRecords(dashboard.daily as DailyRecord[])
      setMessage('Your check-in has been saved.')
    } catch {
      setMessage(submitted ? 'Your check-in may have saved, but energy could not be verified. Please contact support before trying again.' : 'Unable to save your check-in. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const firstName = name.split(/\s+/)[0]
  return <main className="client-checkin">
    <header className="client-checkin-header">
      <a className="client-checkin-brand" href="/daily-checkin"><img src="/client-checkin-logo.png" alt="" /><span><strong>ManuFit</strong><small>Better Habits. A Healthier You.</small></span></a>
      <div className="client-header-actions"><label className="client-date"><FiCalendar /><span className="client-visually-hidden">Check-in date</span><input type="date" disabled={saving} value={date} onChange={(event) => { setDate(event.target.value || today()); setMessage('') }} /></label><button className="client-signout" type="button" onClick={() => { logout(); window.location.assign('/') }}><FiLogOut /> <span>Sign out</span></button></div>
    </header>
    <div className="client-checkin-content">
      <div className="client-checkin-intro">
        <div><h1>Good Morning{firstName ? `, ${firstName}` : ''}! <FiSun aria-hidden="true" /></h1><p>Track today. A healthier you, one day at a time.</p></div>
        <nav className="client-checkin-nav" aria-label="Client pages"><a className="plate-link" href="/plate-method"><FiCoffee /> Plate Method <FiArrowRight /></a><a className="progress-link" href="/monthly-progress"><FiBarChart2 /> Monthly Progress <FiArrowRight /></a></nav>
      </div>
      {loading && <p role="status">Loading your check-in...</p>}
      {error && <p className="client-checkin-error" role="alert">{error}</p>}
      <fieldset className="client-form-fields" disabled={loading || saving || Boolean(error)}>
      <legend className="client-visually-hidden">Daily check-in</legend>
      <section className="client-card client-portion">
        <Heading icon={<FiCoffee />} title="Portion" question="How was your food portion today?" />
        <OptionGrid label="Portion" options={foodOptions} value={values.food} onChange={(value) => change('food', value)} />
        <div className="client-portion-guide"><h3>Simple Portion Guide</h3><div className="client-guide-content">
          <img className="client-plate" src="/daily-portion-plate.png" alt="Balanced plate with vegetables, protein and carbohydrates" />
          <div className="client-hand-grid">{[
            ['2 fists', 'Vegetables', '½ plate Vegetables', '/daily-hand-fists.png'],
            ['1 palm', 'Protein', '¼ plate Protein', '/daily-hand-palm.png'],
            ['1 cupped hand', 'Carbs', '¼ plate Carbohydrates', '/daily-hand-cupped.png'],
            ['1 thumb', 'Fats', 'Fats', '/daily-hand-thumb.png'],
          ].map(([amount, food, description, image]) => <div className="client-hand" key={food}><strong>{amount}<br />{food}</strong><img src={image} alt="" /><span>{description}</span></div>)}</div>
        </div><p>When the plate is complicated, use your hand.</p></div>
      </section>
      <div className="client-card-grid">
        <section className="client-card client-sleep">
          <Heading icon={<FiMoon />} title="Sleep" question="How long did you sleep last night?" />
          <OptionGrid label="Sleep" options={sleepOptions} value={values.sleep} selectedIndex={sleepIndex(values.sleep)} onChange={(value) => change('sleep', value)} />
          <div className="client-sleep-exact"><div><span>Or enter exact duration</span><div className="client-sleep-inputs"><label><span className="client-visually-hidden">Sleep hours</span><select value={values.sleep ? String(Math.floor(totalMinutes / 60)) : ''} onChange={(event) => setSleepPart(Number(event.target.value), totalMinutes % 60)}><option value="" disabled>Hours</option>{Array.from({ length: 25 }, (_, index) => <option value={index} key={index}>{index} hours</option>)}</select></label><label><span className="client-visually-hidden">Sleep minutes</span><select value={values.sleep ? String(totalMinutes % 60) : ''} onChange={(event) => setSleepPart(Math.floor(totalMinutes / 60), Number(event.target.value))}><option value="" disabled>Minutes</option>{Array.from({ length: 60 }, (_, index) => <option value={index} key={index}>{index} minutes</option>)}</select></label></div></div><div className="client-sleep-total">Total Sleep<strong>{values.sleep ? `${Number(values.sleep).toFixed(2).replace(/\.?0+$/, '')} hours` : '—'}</strong></div></div>
        </section>
        <section className="client-card client-workout"><Heading icon={<FiActivity />} title="Workout" question="Did you work out today?" /><OptionGrid label="Workout" options={workoutOptions} value={values.training} onChange={(value) => change('training', value)} /></section>
        <section className="client-card client-stress"><Heading icon={<FiWind />} title="Stress" question="How has stress affected you today?" /><OptionGrid label="Stress" options={stressOptions} value={values.stress} onChange={(value) => change('stress', value)} /></section>
        <section className="client-card client-energy"><Heading icon={<FiZap />} title="Energy" question="How was your energy level today?" /><OptionGrid label="Energy" options={energyOptions} value={values.energy} onChange={(value) => change('energy', value)} /></section>
      </div>
      <button className="client-save" type="button" disabled={!complete || loading || saving || Boolean(error)} onClick={save}>{saving ? 'Saving...' : 'Save Today'} <FiArrowRight /></button>
      <p className="client-save-message" role="status">{message}</p>
      <footer className="client-score-rule"><strong><FiCheck /> Habit Score Rule (Daily)</strong><span>25 points for each:</span><span>✓ Portion = Good</span><span>✓ Sleep ≥ 7 hours</span><span>✓ Workout / Rest Day</span><span>✓ Stress = Low or Moderate</span></footer>
      </fieldset>
    </div>
  </main>
}
