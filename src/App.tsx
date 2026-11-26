import { ReactNode, useEffect, useState } from 'react'
import MonthlyProgress from './features/monthlytrack/MonthlyTrack'
import HomePage from './components/HomePage'
import ClientDailyCheckIn from './features/client/ClientDailyCheckIn'
import { AuthProvider, Login, ProtectedApp, RegisterPage, useAuth } from './auth'
import { FiActivity, FiArrowRight, FiBarChart2, FiBell, FiBookOpen, FiCalendar, FiCheck, FiCheckCircle, FiChevronDown, FiClock, FiCoffee, FiFileText, FiFrown, FiHeart, FiHome, FiLogOut, FiMeh, FiMoon, FiSettings, FiShield, FiSmile, FiSun, FiTarget, FiUser, FiUsers, FiWind } from 'react-icons/fi'

type CheckInRecord = {
  date: string
  food: string
  sleep: string
  stress: string
  training: string
  submitted_by?: string
}

type CheckInValues = Pick<CheckInRecord, 'food' | 'sleep' | 'stress' | 'training'>

type CheckInCategory = {
  key: keyof CheckInValues
  icon: ReactNode
  title: string
  question: string
  tone: string
  options: { label: string; value: string; icon: ReactNode }[]
}

const categories: CheckInCategory[] = [
  { key: 'food', icon: <FiCoffee />, title: 'Portion', question: 'How was your food portion today?', tone: 'portion', options: [{ label: 'Good', value: 'Good', icon: <FiSmile /> }, { label: 'Average', value: 'Partly', icon: <FiMeh /> }, { label: 'Bad', value: 'Poor', icon: <FiFrown /> }] },
  { key: 'sleep', icon: <FiMoon />, title: 'Sleep', question: 'How many hours did you sleep last night?', tone: 'sleep', options: [{ label: '< 5 hrs', value: '4', icon: <FiMoon /> }, { label: '5–6 hrs', value: '5.5', icon: <FiMoon /> }, { label: '7–8 hrs', value: '7.5', icon: <FiMoon /> }, { label: '9–10 hrs', value: '9.5', icon: <FiMoon /> }, { label: '> 10 hrs', value: '10.5', icon: <FiMoon /> }] },
  { key: 'training', icon: <FiActivity />, title: 'Workout', question: 'Did you work out today?', tone: 'workout', options: [{ label: 'Yes', value: 'Completed', icon: <FiCheck /> }, { label: 'No', value: 'Not completed', icon: <FiFrown /> }, { label: 'Rest Day', value: 'Rest day', icon: <FiMoon /> }] },
  { key: 'stress', icon: <FiWind />, title: 'Stress', question: 'How has stress affected you today?', tone: 'stress', options: [{ label: 'Helped me focus', value: 'Low', icon: <FiTarget /> }, { label: 'Manageable', value: 'Moderate', icon: <FiSmile /> }, { label: 'Made things harder', value: 'High', icon: <FiMeh /> }, { label: 'Overwhelming', value: 'Very High', icon: <FiFrown /> }] },
]

const getToday = () => new Date().toISOString().slice(0, 10)
const formatDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function toCheckInLabel(key: keyof Omit<CheckInRecord, 'date'>, value: string) {
  const normalized = String(value).trim().toLowerCase()
  if (!normalized) return ''
  if (key === 'food') return normalized === 'good' ? 'Good' : normalized === 'partly' || normalized === 'average' ? 'Average' : normalized === 'poor' || normalized === 'bad' ? 'Bad' : ''
  if (key === 'training') return normalized === 'completed' || normalized === 'yes' ? 'Yes' : normalized === 'not completed' || normalized === 'no' ? 'No' : normalized === 'rest day' ? 'Rest Day' : ''
  if (key === 'stress') return normalized === 'low' || normalized === 'helped me focus' ? 'Helped me focus' : normalized === 'medium' || normalized === 'moderate' || normalized === 'manageable' ? 'Manageable' : normalized === 'high' || normalized === 'made things harder' ? 'Made things harder' : normalized === 'very high' || normalized === 'overwhelming' ? 'Overwhelming' : ''
  if (['< 5 hrs', '5–6 hrs', '7–8 hrs', '9–10 hrs', '> 10 hrs'].includes(value)) return value
  const hours = Number(String(value).match(/\d+(?:\.\d+)?/)?.[0] ?? 0)
  if (hours < 5) return '< 5 hrs'
  if (hours <= 6) return '5–6 hrs'
  if (hours <= 8) return '7–8 hrs'
  if (hours <= 10) return '9–10 hrs'
  return '> 10 hrs'
}

function toStoredCheckIn(selections: CheckInValues) {
  const sleepValues: Record<string, string> = { '< 5 hrs': '4', '5–6 hrs': '5.5', '7–8 hrs': '7.5', '9–10 hrs': '9.5', '> 10 hrs': '10.5' }
  const stressValues: Record<string, string> = { 'Helped me focus': 'Low', Manageable: 'Moderate', 'Made things harder': 'High', Overwhelming: 'Very High' }
  return {
    food: selections.food === 'Average' ? 'Partly' : selections.food === 'Bad' ? 'Poor' : 'Good',
    sleep: sleepValues[selections.sleep] ?? selections.sleep,
    stress: stressValues[selections.stress] ?? selections.stress,
    training: selections.training === 'Yes' ? 'Completed' : selections.training === 'No' ? 'Not completed' : 'Rest day',
  }
}

function DailyCheckIn({ view = 'list' }: { view?: 'list' | 'form' }) {
  const { getDashboard, logout } = useAuth()
  const roomId = new URLSearchParams(window.location.search).get('clientId')
  const [selections, setSelections] = useState<CheckInValues>({ food: '', sleep: '', stress: '', training: '' })
  const [records, setRecords] = useState<CheckInRecord[]>([])
  const [saved, setSaved] = useState(false)
  const [editingDate, setEditingDate] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState('Today\'s check-in is saved.')
  const [selectedDate, setSelectedDate] = useState(getToday())
  const [modalOpen, setModalOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [clientName, setClientName] = useState('')

  const PAGE_SIZE = 10

  useEffect(() => {
    getDashboard(roomId ? Number(roomId) : undefined).then((dashboard) => { setRecords(dashboard.daily as CheckInRecord[]); setClientName(dashboard.profile?.name?.trim() ?? '') }).catch(() => setRecords([]))
  }, [])

  useEffect(() => { setCurrentPage(1) }, [records.length])
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE))
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, records.length])
  useEffect(() => {
    const existing = records.find((record) => record.date === selectedDate)
    if (existing) {
      setSelections({ food: toCheckInLabel('food', existing.food), sleep: toCheckInLabel('sleep', existing.sleep), stress: toCheckInLabel('stress', existing.stress), training: toCheckInLabel('training', existing.training) })
      setEditingDate(existing.date)
      setSaved(false)
    } else {
      setSelections({ food: '', sleep: '', stress: '', training: '' })
      setEditingDate(null)
      setSaved(false)
    }
  }, [selectedDate, records])

  const selectOption = (key: keyof typeof selections, value: string) => {
    setSelections((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  const openSuccessModal = (message: string) => {
    setSaveMessage(message)
    setSelections({ food: '', sleep: '', stress: '', training: '' })
    setEditingDate(null)
    setSaved(true)
    setModalOpen(true)
  }

  const saveToday = () => {
    if (Object.values(selections).some((value) => !value)) return

    const recordDate = selectedDate
    const storedSelections = toStoredCheckIn(selections)
    const nextRecord = { date: recordDate, ...storedSelections }
    const nextRecords = [...records.filter((record) => record.date !== recordDate), nextRecord].sort((first, second) => second.date.localeCompare(first.date))

    fetch(`http://localhost:8787/api/daily/${recordDate}`, { method: 'PUT', headers: { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...storedSelections, clientId: roomId ? Number(roomId) : undefined }) }).then((response) => {
      if (!response.ok) throw new Error('save failed')
      setRecords(nextRecords)
      setSaved(true)
      setEditingDate(null)
      setSelections({ food: '', sleep: '', stress: '', training: '' })
      openSuccessModal(editingDate ? 'Entry updated successfully.' : 'Today\'s check-in saved successfully.')
    }).catch(() => {
      setSaveMessage('Unable to save this check-in.')
      setModalOpen(true)
    })
  }

  const editRecord = (record: CheckInRecord) => {
    setSelections({ food: toCheckInLabel('food', record.food), sleep: toCheckInLabel('sleep', record.sleep), stress: toCheckInLabel('stress', record.stress), training: toCheckInLabel('training', record.training) })
    setEditingDate(record.date)
    setSaved(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const hasSelections = Object.values(selections).every(Boolean)
  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE))
  const pageRecords = records.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const showForm = view === 'form'
  const firstName = clientName.split(/\s+/)[0]
  const renderCategory = (key: CheckInCategory['key']) => {
    const category = categories.find((item) => item.key === key)!
    return <div className={`daily-category-main ${category.tone}`}><div className="daily-category-heading"><span className="daily-category-icon">{category.icon}</span><div><h2 id={key === 'food' ? 'portion-title' : undefined}>{category.title}</h2><p>{category.question}</p></div></div><div className={`daily-option-grid ${category.tone}`}>{category.options.map((option) => { const selected = toCheckInLabel(key, selections[key]) === option.label; return <button type="button" key={option.label} aria-pressed={selected} className={`daily-option ${selected ? 'selected' : ''}`} onClick={() => selectOption(key, option.label)}><span className="daily-option-icon">{option.icon}</span><span>{option.label}</span>{selected && <span className="daily-option-check"><FiCheck /></span>}</button> })}</div></div>
  }

  return (
    <main className={showForm ? 'daily-checkin-page' : 'tracker-page'}>
      {showForm && <header className="daily-header"><a className="daily-brand" href="/" aria-label="ManuFit home"><span className="home-kettlebell" aria-hidden="true"><i /><b>♥</b></span><span><strong>ManuFit</strong><small>Better Habits. A Healthier You.</small></span></a><div className="daily-header-actions"><label className="daily-header-date" aria-label="Selected check-in date"><FiCalendar /><input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || getToday())} /></label><button type="button" className="daily-notification" aria-label="Notifications"><FiBell /><i /></button><button type="button" className="daily-profile-avatar" aria-label={firstName ? `${firstName} profile, log out` : 'Client profile, log out'} onClick={() => { logout(); window.location.assign('/') }}>{firstName ? firstName.slice(0, 1).toUpperCase() : <FiUser />}</button></div></header>}
      <div className={showForm ? 'daily-checkin-shell' : 'tracker-shell'}>
        {showForm && (
          <>
          <div className="daily-checkin-greeting"><h1>Good Morning{firstName ? `, ${firstName}` : ''}! <FiSun aria-hidden="true" /></h1><p>Check in today. A healthier you, one day at a time.</p></div>
          <section className="daily-category-card daily-portion-card" aria-labelledby="portion-title">
            {renderCategory('food')}
            <div className="daily-portion-guide" id="simple-portion-guide"><div className="daily-guide-top"><h3>Simple Portion Guide</h3><a href="#simple-portion-guide" className="daily-guide-link"><FiArrowRight /> View Portion Guide</a></div><div className="daily-guide-content"><img className="daily-plate-image" src="/daily-portion-plate.png" alt="Balanced plate split into vegetables, protein, and carbohydrates"/><div className="daily-hand-grid">{[
              ['2 fists', 'Vegetables', '½ plate Vegetables', '/daily-hand-fists.png', 'Two fists'], ['1 palm', 'Protein', '¼ plate Protein', '/daily-hand-palm.png', 'A palm'], ['1 cupped hand', 'Carbs', '¼ plate Carbohydrates', '/daily-hand-cupped.png', 'A cupped hand of rice'], ['1 thumb', 'Fats', 'Portion fats', '/daily-hand-thumb.png', 'A thumb'],
            ].map(([measure, label, portion, image, alt]) => <article className="daily-hand-item" key={label}><strong>{measure}<br />{label}</strong><img src={image} alt={alt}/><small>{portion}</small></article>)}</div></div><p className="daily-guide-caption">When the plate is complicated, use your hand.</p></div>
            <aside className="daily-tip-card portion-tip"><h3>Not sure about portion sizes?</h3><p>Learn a simple way to manage your portion with real food examples (especially for Indian meals).</p><a href="#simple-portion-guide"><FiArrowRight /> View Portion Guide</a></aside>
          </section>
          <div className="daily-paired-categories">
            <section className="daily-category-card daily-sleep-card" aria-label="Sleep check-in">{renderCategory('sleep')}<aside className="daily-tip-card sleep-tip"><span className="daily-tip-symbol"><FiMoon /></span><div><h3>{selections.sleep && Number(toStoredCheckIn(selections).sleep) >= 7 ? 'Well done!' : 'Rest supports your day.'}</h3><p>{selections.sleep ? `You selected ${selections.sleep}. Keep your sleep consistent.` : 'A steady sleep routine supports focus and recovery.'}</p></div></aside></section>
            <section className="daily-category-card daily-workout-card" aria-label="Workout check-in">{renderCategory('training')}<aside className="daily-tip-card workout-tip"><span className="daily-tip-symbol"><FiActivity /></span><div><h3>{selections.training === 'Yes' || selections.training === 'Rest Day' ? 'Great effort!' : 'Every day is a chance to move.'}</h3><p>{selections.training === 'Yes' ? 'Every workout brings you closer to your goals.' : selections.training === 'No' ? 'Start again with your next workout.' : selections.training === 'Rest Day' ? 'Recovery is part of your training.' : 'Choose the option that reflects your day.'}</p></div></aside></section>
          </div>
          <section className="daily-category-card daily-stress-card" aria-label="Stress check-in">{renderCategory('stress')}<aside className="daily-tip-card stress-tip"><span aria-hidden="true">🍃</span><p>Staying calm helps you perform better.</p></aside></section>
          <section className="daily-save-area" aria-label="Save daily check-in">
            <div className="daily-action-row">
              <button className="daily-save-button" disabled={!hasSelections} onClick={saveToday} type="button"><span>{saved ? 'Saved' : 'Save Today'}</span><span aria-hidden="true">→</span></button>
            </div>
            <p className="daily-save-message" role="status">{saved ? saveMessage : ''}</p>
            <footer className="daily-checkin-footer"><img src="/daily-leaves-left.png" alt=""/><p>“Small steps today, a healthier tomorrow.”</p><img src="/daily-leaves-right.png" alt=""/></footer>
          </section>
          </>
        )}

        {modalOpen && (
          <div className="tracker-modal-backdrop" onClick={() => { setModalOpen(false); setSaved(false) }}>
            <div className="tracker-modal" onClick={(event) => event.stopPropagation()}>
              <div className="tracker-modal-icon">✓</div>
              <h3>Success</h3>
              <p>{saveMessage}</p>
              <button type="button" className="tracker-modal-button" onClick={() => { setModalOpen(false); setSaved(false) }}>OK</button>
            </div>
          </div>
        )}

        {!showForm && (
          <section className="history-section" aria-labelledby="history-title">
            <div className="history-heading"><div><h2 id="history-title">Daily history</h2></div><span className="record-count">{records.length} {records.length === 1 ? 'day' : 'days'}</span></div>
            {records.length === 0 ? <p className="empty-history">Your saved check-ins will appear here.</p> : (
              <>
                <div className="history-table-wrap"><table><thead><tr><th>Submitted by</th><th>Date</th><th>Food</th><th>Sleep</th><th>Stress</th><th>Training</th><th>Action</th></tr></thead><tbody>
                  {pageRecords.map((record) => {
                    const trainingStatus = record.training === 'Completed' ? 'success' : record.training === 'Not completed' ? 'danger' : 'neutral'
                    const submittedBy = record.submitted_by || 'Client'
                    return (
                      <tr key={record.date}>
                        <td>{submittedBy}</td>
                        <td>{formatDate(record.date)}</td>
                        <td>{record.food}</td>
                        <td>{record.sleep}</td>
                        <td>{record.stress}</td>
                        <td><span className={`training-badge ${trainingStatus}`}>{record.training === 'Completed' ? 'Completed' : record.training === 'Not completed' ? 'Not completed' : record.training}</span></td>
                        <td><button className="edit-button" onClick={() => editRecord(record)} type="button">Edit</button></td>
                      </tr>
                    )
                  })}
                </tbody></table></div>

                {records.length > PAGE_SIZE && (
                  <div className="history-pagination" aria-label="Daily check-in pagination">
                    <button type="button" className="pager-button" disabled={currentPage === 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>Previous</button>
                    <span className="pager-status">Page {currentPage} of {totalPages}</span>
                    <button type="button" className="pager-button" disabled={currentPage === totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}>Next</button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </main>
  )
}

function MarketingNav() {
  const currentPath = window.location.pathname

  return (
    <header className="marketing-header">
      <div className="marketing-brand" aria-label="ManuFit home">
        <span className="marketing-kettlebell" aria-hidden="true"><i /><b>♥</b></span>
        <div className="marketing-brand-copy">
          <strong>ManuFit</strong>
          <small>Better Habits. A Healthier You.</small>
        </div>
      </div>

      <nav className="marketing-nav" aria-label="Main navigation">
        <a className={currentPath === '/' ? 'active' : ''} href="/">Home</a>
        <a className={currentPath === '/how-it-works' ? 'active' : ''} href="/how-it-works">How It Works</a>
        <a className={currentPath === '/about' ? 'active' : ''} href="/about">About</a>
      </nav>

      <div className="marketing-actions">
        <a className="marketing-login" href="/login">Login</a>
        <a className="marketing-start" href="/register">Get Started</a>
      </div>
    </header>
  )
}

function AboutPage() {
  return (
    <main className="marketing-shell about-page">
      <MarketingNav />

      <div className="marketing-inner about-inner">
        <section className="about-layout" aria-label="About Manu">
          <div className="about-story">
            <p className="about-eyebrow">ABOUT MANUFIT</p>
            <h1>Hi, I’m Manu</h1>
            <h2>Fitness Coach <span>·</span> Psychology Graduate<br />Cognitive Neuroscience Enthusiast</h2>

            <div className="about-story-copy">
              <p>
                My fitness journey began in high school. I was overweight and experienced bullying because of my body.
                I started doing push-ups and jogging, gradually becoming fitter. After school, I became a fitness trainer.
              </p>
              <p>
                Over time, I realised that exercise alone isn’t enough. <strong>Healthy eating, good sleep and consistent
                daily habits</strong> are equally important for lasting results. This motivated me to study psychology and
                explore cognitive neuroscience to better understand human behaviour, motivation and habits.
              </p>
              <p>
                My motivation is also personal. I lost my <strong>uncle and a neighbour to complications of diabetes.</strong>
                Seeing the emotional and financial impact on families made me realise how important long-term health is.
              </p>
              <p>
                I also understand that regular gym sessions are not practical for everyone. But building healthier habits
                doesn’t have to start in a gym. <strong>Simple home workouts, regular physical activity, balanced eating and
                adequate sleep</strong> can make a meaningful difference.
              </p>
            </div>

            <p className="about-origin">
              <strong>That’s why I started ManuFit:</strong> to help people build realistic, sustainable habits through
              simple daily check-ins, personal guidance and accountability.
            </p>
          </div>

          <figure className="about-portrait">
            <img src="/manu-about-portrait.jpg" alt="Manu, ManuFit founder and fitness coach" />
          </figure>

          <aside className="about-credentials" aria-label="Experience, education and contact">
            <div className="about-credential-grid">
              <article className="about-credential about-experience">
                <span className="about-credential-icon"><FiActivity aria-hidden="true" /></span>
                <div><h3>10+ Years Experience</h3><p>in Fitness Coaching and Training</p></div>
              </article>
              <article className="about-credential about-gayo">
                <span className="about-wordmark">GAYO</span>
                <span className="about-credential-divider" aria-hidden="true" />
                <h3>GAYO Certified<br />Fitness Coach</h3>
              </article>
              <article className="about-credential about-ignou">
                <span className="about-ignou-mark"><strong>IGNOU</strong><small>THE PEOPLE’S<br />UNIVERSITY</small></span>
                <span className="about-credential-divider" aria-hidden="true" />
                <h3>BA Psychology<br />(IGNOU)</h3>
              </article>
              <article className="about-credential about-research">
                <span className="about-credential-icon"><FiBookOpen aria-hidden="true" /></span>
                <div><h3>Independent Research Interest</h3><p>Cognitive neuroscience<br />(Habits, Motivation, Behaviour)</p></div>
              </article>
            </div>

            <section className="about-connect">
              <h2>Connect with Me</h2>
              <a href="https://www.linkedin.com/in/manulal-padath-manoharan" target="_blank" rel="noreferrer">
                <span className="about-linkedin-mark" aria-hidden="true">in</span>
                <span><strong>Manual Padath Manoharan</strong><small>linkedin.com/in/manulal-padath-manoharan</small></span>
              </a>
            </section>
          </aside>
        </section>

        <section className="about-principles" aria-label="ManuFit principles">
          <article>
            <span className="about-principle-icon science"><FiActivity aria-hidden="true" /></span>
            <div><h2>Science + Practice</h2><p>Evidence-based guidance<br />for real-life change.</p></div>
          </article>
          <article>
            <span className="about-principle-icon habits"><FiHeart aria-hidden="true" /></span>
            <div><h2>Healthy Habits</h2><p>The right mix of eating,<br />sleep and exercise.</p></div>
          </article>
          <article>
            <span className="about-principle-icon flexible"><FiHome aria-hidden="true" /></span>
            <div><h2>Flexible for Everyone</h2><p>From gym training to simple<br />home workouts.</p></div>
          </article>
        </section>

        <section className="about-quote" aria-label="ManuFit philosophy">
          <span className="about-quote-brand" aria-hidden="true"><i /><b>♥</b></span>
          <span className="about-quote-divider" aria-hidden="true" />
          <p>“Small, consistent habits can<br />create long-term health and a better life.”</p>
        </section>
      </div>
    </main>
  )
}

const howItWorksSteps = [
  { title: 'Create Your Account', description: 'Sign up and share a few details about yourself.', image: '/how-step-account.png', alt: 'Phone profile with a sign-up button', tip: 'It takes less than 2 minutes.', icon: <FiUser /> },
  { title: 'Daily Check-ins', description: 'Log your nutrition, sleep, workout and stress in one simple page.', image: '/how-step-checkins.png', alt: 'Phone showing nutrition, sleep, workout, and stress check-ins', tip: 'Small steps every day.', icon: <FiCalendar /> },
  { title: 'See Your Progress', description: 'Watch your habits improve over time with clear insights.', image: '/how-step-progress.png', alt: 'Progress chart with an upward trend', tip: 'Real data. Real progress.', icon: <FiBarChart2 /> },
  { title: 'Get Expert Guidance', description: 'Receive support and personalized suggestions from a real trainer.', image: '/how-step-coach.png', alt: 'ManuFit trainer offering guidance', tip: 'You’re not alone. We’re here to help.', icon: <FiUsers /> },
  { title: 'Build a Healthier You', description: 'Small, consistent steps lead to big, long-term results.', image: '/how-step-healthy.png', alt: 'Woman celebrating a healthier lifestyle', tip: 'Better habits. A brighter you.', icon: <FiHeart /> },
]

function HowItWorksPage() {
  return (
    <main className="marketing-shell how-it-works-page">
      <MarketingNav />
      <div className="how-page-main">
        <img className="how-page-slogan" src="/how-top-slogan.png" alt="Same you, a healthier tomorrow" />
        <header className="how-page-title"><h1>How It Works</h1><p>A simple process. Real support. Lasting results.</p></header>
        <section className="how-steps-grid" aria-label="How ManuFit works">
          {howItWorksSteps.map((step, index) => <article className={`how-step-card how-step-${index + 1}`} key={step.title}>
            <img className="how-step-art" src={step.image} alt={step.alt} />
            <h2>{step.title}</h2>
            <p className="how-step-description">{step.description}</p>
            <div className="how-step-tip"><span>{step.icon}</span><p>{step.tip}</p></div>
          </article>)}
        </section>
        <footer className="how-bottom-banner">
          <img className="how-bottom-leaf how-bottom-leaf-left" src="/how-leaf-left.png" alt="" />
          <div className="how-bottom-quote"><span className="how-bottom-logo" aria-hidden="true"><i /><b>♥</b></span><p>“Better habits aren’t built in a day,<br />but they start with a single check-in.”</p></div>
          <div className="how-bottom-benefit"><span><FiCheckCircle /></span><strong>Real Change</strong><small>Practical &amp; sustainable</small></div>
          <div className="how-bottom-benefit"><span><FiShield /></span><strong>Your Data is Secure</strong><small>We respect your privacy</small></div>
          <div className="how-bottom-benefit"><span><FiUsers /></span><strong>A Healthier, Happier You</strong><small>Not just for now, but for life.</small></div>
          <img className="how-bottom-leaf how-bottom-leaf-right" src="/how-leaf-right.png" alt="" />
        </footer>
      </div>
    </main>
  )
}

function SettingsPage() {
  return (
    <main className="dashboard-page settings-page">
      <header className="dashboard-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> SETTINGS</p>
          <h1>Team settings</h1>
        </div>
      </header>
      <div className="directory-grid">
        <section className="dashboard-card">
          <span className="card-kicker">PROFILE</span>
          <h2>Business details</h2>
          <p>Manage your training business and account preferences here.</p>
        </section>
        <section className="dashboard-card">
          <span className="card-kicker">TEAM</span>
          <h2>Trainer access</h2>
          <p>Owner and trainer visibility is managed in this secure settings area.</p>
        </section>
      </div>
    </main>
  )
}

function TrainerManagementPage() {
  return (
    <main className="dashboard-page settings-page owner-settings-page">
      <header className="dashboard-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> OWNER SETTINGS</p>
          <h1>Trainer management</h1>
          <p className="settings-summary">Manage trainer access and ownership-level permissions.</p>
        </div>
      </header>
      <section className="dashboard-card owner-management-card">
        <span className="card-kicker">OWNER ONLY</span>
        <h2>Trainer access</h2>
        <p>Trainer accounts can manage assigned client rooms, but only the owner can manage trainer access.</p>
      </section>
    </main>
  )
}

function AccessDeniedPage() {
  return (
    <main className="dashboard-page">
      <section className="dashboard-card access-denied-card">
        <span className="card-kicker">ACCESS RESTRICTED</span>
        <h1>Owner access required.</h1>
        <p>Trainer Management is available only to the ManuFit owner.</p>
        <a href="/">Return to dashboard</a>
      </section>
    </main>
  )
}

const trainerNavigation = [
  { path: '/trainer', label: 'Dashboard', icon: <FiHome /> },
  { path: '/trainer/clients', label: 'Clients', icon: <FiUsers /> },
  { path: '/trainer/daily-checkins', label: 'Daily Check-ins', icon: <FiCalendar /> },
  { path: '/trainer/measurements', label: 'Measurements', icon: <FiBarChart2 /> },
  { path: '/trainer/reports', label: 'Reports', icon: <FiFileText /> },
  { path: '/settings', label: 'Settings', icon: <FiSettings /> },
]

function TrainerPortalShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const currentPath = window.location.pathname
  const isOverview = currentPath === '/trainer' || currentPath === '/' || currentPath === '/dashboard'
  const isClientsPage = currentPath === '/trainer/clients' || currentPath === '/admin/clients'
  const isCheckinsPage = currentPath === '/trainer/daily-checkins' || currentPath === '/trainer/daily-checkin'
  const displayName = isOverview ? user?.email ?? (user?.role === 'owner' ? 'Owner' : 'Trainer') : 'Coach Manu'
  const profileInitial = isOverview
    ? (user?.email?.trim().charAt(0).toUpperCase() || (user?.role === 'owner' ? 'O' : 'T'))
    : 'CM'
  const sectionTitle = currentPath === '/trainer/clients' || currentPath === '/admin/clients' || currentPath.startsWith('/admin/clients/') ? 'Clients' : currentPath.includes('daily-check') ? 'Daily Check-ins' : currentPath.includes('measurements') ? 'Measurements' : currentPath.includes('reports') ? 'Reports' : currentPath.includes('settings') ? 'Settings' : 'Dashboard'
  const sectionSubtitle = isClientsPage ? 'View and manage your clients.' : sectionTitle === 'Dashboard' ? 'Quick overview of your clients.' : sectionTitle === 'Daily Check-ins' ? 'See what your clients have tracked today.' : `Manage ${sectionTitle.toLowerCase()} across your client rooms.`

  return (
    <div className={`trainer-portal ${isOverview ? 'trainer-portal-dashboard' : ''}${isClientsPage ? ' trainer-portal-clients' : ''}${isCheckinsPage ? ' trainer-portal-checkins' : ''}`}>
      <aside className="trainer-portal-sidebar">
        <a className="trainer-portal-brand" href="/trainer" aria-label="ManuFit Trainer Portal dashboard">
          <img className="trainer-portal-mark" src={isOverview ? '/manufit-dashboard-logo.png' : isClientsPage ? '/manufit-clients-logo.png' : '/trainer-portal-logo.png'} alt="" aria-hidden="true" />
          <span><strong>ManuFit</strong><small>Trainer Portal</small></span>
        </a>
        <nav className="trainer-portal-nav" aria-label="Trainer portal">
          {trainerNavigation.map((item) => {
            const active = item.path === '/trainer' ? currentPath === '/trainer' || currentPath === '/' || currentPath === '/dashboard' : currentPath === item.path || (item.path === '/trainer/clients' && currentPath.startsWith('/admin/clients/')) || (item.path === '/settings' && currentPath === '/settings/trainers')
            return <a key={item.path} className={active ? 'active' : ''} href={item.path}><span aria-hidden="true">{item.icon}</span>{item.label}</a>
          })}
        </nav>
        <button className="trainer-portal-logout" type="button" onClick={() => { logout(); window.location.assign('/') }}><FiLogOut size={18} />Log Out</button>
      </aside>
      <div className="trainer-portal-main">
        <header className="trainer-portal-topbar">
          <div className="trainer-portal-heading"><h1>{sectionTitle}</h1><p>{sectionSubtitle}</p></div>
          <div className="trainer-portal-account">{isClientsPage ? <span className="trainer-notifications" role="img" aria-label="Notifications"><FiBell /><i /></span> : <button type="button" className="trainer-notifications" aria-label="Notifications"><FiBell /><i /></button>}{isOverview || isClientsPage || isCheckinsPage ? <img className="coach-profile-photo" src="/coach-manu-profile.jpg" alt="Coach Manu profile" /> : <span className="coach-profile-photo" aria-hidden="true">{profileInitial}</span>}<span><strong>{isOverview ? 'Coach Manu' : displayName}</strong><small>{user?.role === 'owner' ? 'Owner' : 'Trainer'}</small></span><FiChevronDown className="trainer-account-chevron" /></div>
        </header>
        <div className="trainer-portal-content">{children}</div>
      </div>
    </div>
  )
}

type PortalClient = { id: number; email: string; name: string; goal: string; created_at?: string }
type PortalDashboard = { monthly: Array<{ date: string; weight: number; weight_unit: string; waist: number; waist_unit: string; chest?: number; hips?: number; arms?: number; thighs?: number; photos?: string[] }> }
type TrainerDashboardData = {
  date: string
  totalClients: number
  checkedIn: number
  notCheckedIn: number
  progressingWell: number
  checkins: Array<{ client_id: number; name: string | null; email: string | null; portion: string | null; sleep_hours: number | null; workout_status: string | null; stress_level: string | null; date: string | null }>
}

function usePortalClients() {
  const [clients, setClients] = useState<PortalClient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}` }
    fetch('http://localhost:8787/api/trainer/clients', { headers })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error ?? 'Unable to load clients.')
        setClients((payload.clients ?? []) as PortalClient[])
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false))
  }, [])

  return { clients, loading, error }
}

function TrainerOverviewPage() {
  const [dashboard, setDashboard] = useState<TrainerDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const today = getToday()

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}` }
    const controller = new AbortController()
    let requestInFlight = false
    const loadDashboard = async () => {
      if (requestInFlight) return
      requestInFlight = true
      try {
        const response = await fetch(`http://localhost:8787/api/trainer/dashboard?date=${today}`, { headers, signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Unable to load trainer dashboard.')
        setDashboard(data as TrainerDashboardData)
        setError('')
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load trainer dashboard.')
      } finally {
        requestInFlight = false
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadDashboard()
    const refreshTimer = window.setInterval(() => { void loadDashboard() }, 30000)
    window.addEventListener('focus', loadDashboard)
    return () => {
      controller.abort()
      window.clearInterval(refreshTimer)
      window.removeEventListener('focus', loadDashboard)
    }
  }, [today])

  const totalClients = dashboard?.totalClients ?? 0
  const checkedInPercent = totalClients ? Math.round(((dashboard?.checkedIn ?? 0) / totalClients) * 100) : 0
  const displayMetric = loading || error ? '—' : undefined
  return <main className="dashboard-page trainer-overview-page">
    <div className="trainer-dashboard-content">
      <div className="trainer-dashboard-stats">
        <article className="trainer-dashboard-stat blue"><span className="trainer-dashboard-stat-icon"><FiUsers aria-hidden="true" /></span><div><strong>{displayMetric ?? totalClients}</strong><span>Total Clients</span></div></article>
        <article className="trainer-dashboard-stat mint"><span className="trainer-dashboard-stat-icon"><FiCheck aria-hidden="true" /></span><div><strong>{displayMetric ?? dashboard?.checkedIn ?? 0}</strong><span>Checked in Today<br />({displayMetric ?? `${checkedInPercent}%`})</span></div></article>
        <article className="trainer-dashboard-stat pink"><span className="trainer-dashboard-stat-icon"><FiClock aria-hidden="true" /></span><div><strong>{displayMetric ?? dashboard?.notCheckedIn ?? 0}</strong><span>Not Checked In</span></div></article>
        <article className="trainer-dashboard-stat purple"><span className="trainer-dashboard-stat-icon"><FiBarChart2 aria-hidden="true" /></span><div><strong>{displayMetric ?? dashboard?.progressingWell ?? 0}</strong><span>Progressing Well</span></div></article>
      </div>

      <section className="trainer-dashboard-summary" aria-labelledby="trainer-dashboard-summary-title">
        <div className="trainer-dashboard-summary-head">
          <FiCalendar className="trainer-dashboard-calendar" aria-hidden="true" />
          <div><h2 id="trainer-dashboard-summary-title">Today’s Check-in Summary</h2><p>{formatDate(today)}</p></div>
          <a className="trainer-dashboard-view-all" href="/trainer/daily-checkins">View All Daily Check-ins <FiArrowRight aria-hidden="true" /></a>
        </div>
        {error ? <p className="trainer-dashboard-error" role="alert">{error}</p> : (
          <div className="trainer-dashboard-summary-body">
            <div className="trainer-dashboard-donut-wrap" role="img" aria-label={`${loading ? 'Loading' : `${checkedInPercent}%`} of clients checked in`}>
              <svg className="trainer-dashboard-donut" viewBox="0 0 100 100" aria-hidden="true">
                <circle className="trainer-dashboard-donut-track" cx="50" cy="50" r="42" pathLength="100" />
                <circle className="trainer-dashboard-donut-value" cx="50" cy="50" r="42" pathLength="100" style={{ strokeDasharray: `${loading ? 0 : checkedInPercent} ${loading ? 100 : 100 - checkedInPercent}` }} />
              </svg>
              <div className="trainer-dashboard-donut-label"><strong>{displayMetric ?? `${checkedInPercent}%`}</strong><span>Checked In</span></div>
            </div>
            <div className="trainer-dashboard-divider" aria-hidden="true" />
            <div className="trainer-dashboard-counts">
              <div className="trainer-dashboard-count-row"><span className="trainer-dashboard-count-icon"><FiCheck aria-hidden="true" /></span><strong>{displayMetric ?? dashboard?.checkedIn ?? 0}</strong><span>Checked In</span></div>
              <div className="trainer-dashboard-count-row"><span className="trainer-dashboard-count-icon clock"><FiClock aria-hidden="true" /></span><strong>{displayMetric ?? dashboard?.notCheckedIn ?? 0}</strong><span>Not Checked In</span></div>
            </div>
          </div>
        )}
      </section>
    </div>
  </main>
}

function TrainerMeasurementsPage() {
  const { clients, loading, error } = usePortalClients()
  const [selectedId, setSelectedId] = useState('')
  const [dashboard, setDashboard] = useState<PortalDashboard | null>(null)
  const [dataLoading, setDataLoading] = useState(false)
  const selectedClient = clients.find((client) => String(client.id) === selectedId)

  useEffect(() => {
    if (!clients.length || selectedId) return
    setSelectedId(String(clients[0].id))
  }, [clients, selectedId])

  useEffect(() => {
    if (!selectedId) return
    setDataLoading(true)
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}` }
    fetch(`http://localhost:8787/api/dashboard?clientId=${selectedId}`, { headers })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Unable to load measurements.')
        setDashboard(data as PortalDashboard)
      })
      .catch(() => setDashboard(null))
      .finally(() => setDataLoading(false))
  }, [selectedId])

  const measurements = [...(dashboard?.monthly ?? [])].reverse()
  const first = measurements[0]
  const latest = measurements[measurements.length - 1]
  const weightChange = first && latest ? Number(latest.weight) - Number(first.weight) : 0
  const waistChange = first && latest ? Number(latest.waist) - Number(first.waist) : 0

  return <main className="dashboard-page trainer-data-page">
    <header className="dashboard-header"><div><p className="eyebrow"><span className="eyebrow-dot" /> MEASUREMENTS</p><h1>Progress you can see.</h1><p className="dashboard-intro">Track body measurements over time and keep the conversation focused on progress.</p></div></header>
    <section className="trainer-data-panel">
      <div className="trainer-data-toolbar"><label>Client<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} disabled={loading || !clients.length}><option value="">Select a client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name || client.email}</option>)}</select></label><a className="client-view-button" href={selectedClient ? `/admin/clients/${selectedClient.id}` : '/trainer/clients'}>Open client room <FiArrowRight /></a></div>
      {loading || dataLoading ? <p className="empty-history">Loading measurement history...</p> : error ? <p className="auth-error">{error}</p> : !clients.length ? <p className="empty-history">Add a client to start reviewing measurements.</p> : !measurements.length ? <p className="empty-history">No measurements have been recorded for this client yet.</p> : <>
        <div className="measurement-summary-grid"><article><span>Latest weight</span><strong>{latest?.weight} {latest?.weight_unit}</strong><small>{weightChange <= 0 ? `${Math.abs(weightChange).toFixed(1)} ${latest?.weight_unit} down` : `${weightChange.toFixed(1)} ${latest?.weight_unit} up`} since first entry</small></article><article><span>Latest waist</span><strong>{latest?.waist} {latest?.waist_unit}</strong><small>{waistChange <= 0 ? `${Math.abs(waistChange).toFixed(1)} ${latest?.waist_unit} down` : `${waistChange.toFixed(1)} ${latest?.waist_unit} up`} since first entry</small></article><article><span>Entries</span><strong>{measurements.length}</strong><small>progress records</small></article></div>
        <div className="measurement-history"><div className="section-header"><h2>{selectedClient?.name} measurement history</h2><span>{measurements.length} entries</span></div><div className="history-table-wrap"><table><thead><tr><th>Date</th><th>Weight</th><th>Waist</th><th>Chest</th><th>Hips</th><th>Notes</th></tr></thead><tbody>{[...measurements].reverse().map((entry) => <tr key={entry.date}><td>{formatDate(entry.date)}</td><td>{entry.weight} {entry.weight_unit}</td><td>{entry.waist} {entry.waist_unit}</td><td>{entry.chest ?? '—'}</td><td>{entry.hips ?? '—'}</td><td>{entry.photos?.length ? `${entry.photos.length} progress photo${entry.photos.length === 1 ? '' : 's'}` : '—'}</td></tr>)}</tbody></table></div></div>
      </>}
    </section>
  </main>
}

function TrainerReportsPage() {
  const { clients, loading, error } = usePortalClients()
  const today = new Date().toISOString().slice(0, 10)
  const start = `${today.slice(0, 7)}-01`
  const openReport = (client: PortalClient) => {
    const params = new URLSearchParams({ clientId: String(client.id), start, end: today, name: client.name || 'Client' })
    window.open(`/report?${params.toString()}`, '_blank', 'noopener,noreferrer')
  }

  return <main className="dashboard-page trainer-data-page">
    <header className="dashboard-header"><div><p className="eyebrow"><span className="eyebrow-dot" /> PROGRESS REPORTS</p><h1>Make progress tangible.</h1><p className="dashboard-intro">Review a client’s check-ins and measurements in a clean, print-ready summary.</p></div></header>
    <section className="trainer-data-panel"><div className="section-header"><div><span className="card-kicker">CLIENT REPORTS</span><h2>Choose a client</h2></div><span>{clients.length} clients</span></div>{loading ? <p className="empty-history">Loading clients...</p> : error ? <p className="auth-error">{error}</p> : clients.length ? <div className="report-client-list">{clients.map((client) => <article key={client.id}><span className="trainer-avatar">{(client.name || client.email).slice(0, 1).toUpperCase()}</span><div><h3>{client.name || 'New client'}</h3><p>{client.goal || 'No goal added yet.'}</p></div><button className="client-view-button" type="button" onClick={() => openReport(client)}>View report <FiArrowRight /></button></article>)}</div> : <p className="empty-history">Add a client to generate progress reports.</p>}</section>
  </main>
}

export function DashboardShell({ initialTab, initialDailyView }: { initialTab?: 'daily' | 'monthly'; initialDailyView?: 'list' | 'form' }) {
  const { logout, user } = useAuth()
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>(initialTab ?? 'daily')
  const [dailyView, setDailyView] = useState<'list' | 'form'>(initialDailyView ?? 'list')
  const clientDailyForm = user?.role === 'client' && activeTab === 'daily' && dailyView === 'form'

  useEffect(() => { if (initialTab) setActiveTab(initialTab); if (initialDailyView) setDailyView(initialDailyView) }, [initialTab, initialDailyView])

  const menuItems = [
    { key: 'daily', label: 'Daily Check-in', icon: <FiCalendar size={18} /> },
    { key: 'monthly', label: 'Monthly Progress', icon: <FiBarChart2 size={18} /> },
  ] as const

  return (
    <div className={`dashboard-admin-shell ${clientDailyForm ? 'client-daily-shell' : ''}`}>
      <aside className="admin-sidebar">
        <div className="admin-brand"><div className="mf-logo-mark admin-brand-mark" aria-hidden="true" /><div><div className="admin-brand-name">ManuFit</div><div className="admin-brand-subtitle">Client dashboard</div></div></div>
        <nav className="admin-menu" aria-label="Dashboard navigation">
          {menuItems.map((item) => (
            <div key={item.key} className="admin-menu-group">
              <button type="button" className={`admin-menu-item ${activeTab === item.key ? 'active' : ''}`} onClick={() => {
                setActiveTab(item.key)
                if (item.key === 'daily') { setDailyView('list'); window.history.pushState({}, '', '/daily-checkin') }
                else { window.history.pushState({}, '', '/monthly-progress') }
              }}><span className="admin-menu-icon">{item.icon}</span>{item.label}</button>
              {item.key === 'daily' && activeTab === 'daily' && (
                <div className="admin-submenu">
                  <button type="button" className={`admin-submenu-item ${dailyView === 'list' ? 'active' : ''}`} onClick={() => { setDailyView('list'); window.history.pushState({}, '', '/daily-checkin') }}>Check-in history</button>
                  <button type="button" className={`admin-submenu-item ${dailyView === 'form' ? 'active' : ''}`} onClick={() => { setDailyView('form'); window.history.pushState({}, '', '/daily-checkin/form') }}>Daily Check-in</button>
                </div>
              )}
            </div>
          ))}
        </nav>
        <button type="button" className="admin-logout" onClick={() => { logout(); window.location.assign('/') }}><FiLogOut size={16} />Sign out</button>
      </aside>
      <main className="admin-content">
        <header className="admin-topbar"><div className="admin-user-pill" aria-label="User profile"><span className="admin-user-icon"><FiUser size={16} /></span></div></header>
        <div className="admin-panel">{activeTab === 'daily' ? <DailyCheckIn view={dailyView} /> : <MonthlyProgress />}</div>
      </main>
    </div>
  )
}

function RoleRedirect({ to }: { to: string }) {
  useEffect(() => { window.location.replace(to) }, [to])
  return <main className="auth-page"><p className="auth-loading">Returning to your check-in...</p></main>
}

function AppRoutes() {
  const { user, loading } = useAuth()
  const currentPath = window.location.pathname

  if (loading) return <main className="auth-page"><p className="auth-loading">Opening your training room...</p></main>

  if (!user) {
    if (currentPath === '/login') return <Login />
    if (currentPath === '/register') return <RegisterPage />
    if (currentPath === '/' || currentPath === '/about' || currentPath === '/how-it-works') return <PublicMarketingPage />
    if (currentPath === '/daily-checkin' || currentPath === '/daily-checkin/form' || currentPath === '/dailytrack' || currentPath === '/dailytrack/list' || currentPath === '/dailytrack/form' || currentPath === '/monthly-progress' || currentPath === '/plate-method' || currentPath === '/progress-photos-guide' || currentPath === '/monthlytrack' || currentPath === '/profile' || currentPath === '/dashboard' || currentPath === '/report' || currentPath === '/trainer' || currentPath === '/trainer/clients' || currentPath === '/trainer/daily-checkins' || currentPath === '/trainer/daily-checkin' || currentPath === '/trainer/measurements' || currentPath === '/trainer/reports' || currentPath === '/admin/clients' || currentPath.startsWith('/admin/clients/') || currentPath === '/settings' || currentPath === '/settings/trainers') return <Login />
    return <HomePage />
  }

  const isClient = user.role === 'client'
  const isTrainerOrOwner = user.role === 'trainer' || user.role === 'owner'

  if (isClient) {
    if (currentPath === '/daily-checkin') return <ClientDailyCheckIn />
    if (currentPath === '/monthly-progress') return <MonthlyProgress />
    const pendingPages: Record<string, string> = { '/monthly-progress': 'Monthly Progress', '/plate-method': 'Plate Method', '/progress-photos-guide': 'Progress Photos Guide' }
    if (pendingPages[currentPath]) return <main className="client-coming-soon"><h1>{pendingPages[currentPath]}</h1><p>This page is coming soon.</p><a href="/daily-checkin">Back to Daily Check-in</a></main>
    return <RoleRedirect to="/daily-checkin" />
  }

  if (isTrainerOrOwner) {
    const withPortal = (page: ReactNode) => user.mustChangePassword ? page : <TrainerPortalShell>{page}</TrainerPortalShell>
    if (currentPath === '/' || currentPath === '/dashboard' || currentPath === '/trainer') return withPortal(<TrainerOverviewPage />)
    if (currentPath === '/profile') return withPortal(<ProtectedApp />)
    if (currentPath === '/daily-checkin' || currentPath === '/dailytrack' || currentPath === '/dailytrack/list' || currentPath === '/daily-checkin/form' || currentPath === '/dailytrack/form' || currentPath === '/trainer/daily-checkins' || currentPath === '/trainer/daily-checkin' || currentPath === '/monthly-progress' || currentPath === '/monthlytrack') return withPortal(<ProtectedApp />)
    if (currentPath === '/admin/clients' || currentPath === '/trainer/clients') return withPortal(<ProtectedApp />)
    if (currentPath.startsWith('/admin/clients/')) return withPortal(<ProtectedApp />)
    if (currentPath === '/trainer/measurements') return withPortal(<TrainerMeasurementsPage />)
    if (currentPath === '/trainer/reports') return withPortal(<TrainerReportsPage />)
    if (currentPath === '/report') return <ProtectedApp />
    if (currentPath === '/settings/trainers') return withPortal(user.role === 'owner' ? <TrainerManagementPage /> : <AccessDeniedPage />)
    if (currentPath === '/settings') return withPortal(<SettingsPage />)
    if (currentPath === '/about' || currentPath === '/how-it-works') return <PublicMarketingPage />
    return withPortal(<ProtectedApp />)
  }

  return <HomePage />
}

function PublicMarketingPage() {
  const currentPath = window.location.pathname
  if (currentPath === '/about') return <AboutPage />
  if (currentPath === '/how-it-works') return <HowItWorksPage />
  return <HomePage />
}

function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>
}

export default App
