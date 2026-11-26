import { createContext, FormEvent, ReactNode, useContext, useEffect, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FiCheck, FiFrown, FiMeh, FiSmile, FiUsers } from 'react-icons/fi'
import ClientProfileDashboard from './components/ClientProfileDashboard'
import { classifyDailyCheckInMood, filterDailyCheckIns, TrainerDailyCheckIn } from './features/trainer/dailyCheckins'

// TEMPORARY TESTING-ONLY AUTH: restore password-based authentication before real clients use this app.
export type User = { id: number; email: string | null; phone?: string | null; role: 'owner' | 'trainer' | 'client'; clientId: number | null; mustChangePassword?: boolean }
export type DashboardData = { profile: { name: string; goal: string; phone: string } | null; daily: any[]; monthly: any[]; slots: any[]; reports: any[] }
export const API = 'http://localhost:8787/api'

type ClientEntry = { id: number; email: string; name: string; goal: string; created_at?: string; createdAt?: string; habitScore?: number | null; clientId?: number | null }
type TrainerDailyDashboard = {
  totalClients: number
  checkedIn: number
  checkins: TrainerDailyCheckIn[]
}
type RangeKey = 'thisMonth' | 'last30' | 'custom'

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (contact: string) => Promise<string | null>;
  register: (data: RegistrationData) => Promise<string | null>;
  logout: () => void;
  changePassword: (password: string) => Promise<string | null>;
  updateProfile: (profile: { name: string; goal: string; age: number | string; gender: string }) => Promise<string | null>;
  getDashboard: (clientId?: number) => Promise<DashboardData>
}
type RegistrationData = {
  name?: string
  email: string
  phone: string
  gender?: string
  dateOfBirth?: string
  goals?: string[]
  weight?: number
  height?: number
  activityLevel?: string
  medicalConditions?: string
  injuries?: string
  medication?: string
  allergies?: string
  notes?: string
}
const AuthContext = createContext<AuthContextValue | null>(null)

const formatDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const formatClientJoined = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}
const getToday = () => new Date().toISOString().slice(0, 10)
const addDays = (dateString: string, days: number) => {
  const date = new Date(`${dateString}T00:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}
const getRangeDays = (start: string, end: string) => {
  const dates: string[] = []
  const current = new Date(`${start}T00:00:00`)
  const finish = new Date(`${end}T00:00:00`)
  while (current <= finish) {
    dates.push(current.toISOString().slice(0, 10))
    current.setDate(current.getDate() + 1)
  }
  return dates
}
const computeDateRange = (key: RangeKey, customStart?: string, customEnd?: string) => {
  const today = getToday()
  if (key === 'last30') return { start: addDays(today, -29), end: today }
  if (key === 'thisMonth') {
    const current = new Date(`${today}T00:00:00`)
    return { start: `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-01`, end: today }
  }
  return { start: customStart || today, end: customEnd || today }
}
const parseSleepHours = (value: string) => {
  const match = String(value).match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : 0
}
const parseStressScore = (value: string) => {
  const normalized = String(value).toLowerCase()
  if (normalized === 'low') return 1
  if (normalized === 'medium' || normalized === 'moderate') return 2
  if (normalized === 'high') return 3
  if (normalized === 'very high') return 4
  return 0
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => { const saved = localStorage.getItem('manufit-user'); return saved ? JSON.parse(saved) as User : null })
  const [loading, setLoading] = useState(Boolean(user))
  useEffect(() => { if (!user) { setLoading(false); return }; fetch(`${API}/auth/me`, { headers: authHeaders() }).then((response) => { if (!response.ok) logout(); return response.json() }).catch(() => logout()).finally(() => setLoading(false)) }, [])
  function authHeaders() { return { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' } }
  async function login(contact: string) { try { const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contact }) }); const data = await response.json(); if (!response.ok) return data.error ?? 'Unable to sign in'; localStorage.setItem('manufit-token', data.token); localStorage.setItem('manufit-user', JSON.stringify(data.user)); setUser(data.user); return null } catch { return 'Unable to reach the ManuFit server. Start the API and try again.' } }
  async function register(data: RegistrationData) { try { const response = await fetch(`${API}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const payload = await response.json(); if (!response.ok) return payload.error ?? 'Unable to create your account'; localStorage.setItem('manufit-token', payload.token); localStorage.setItem('manufit-user', JSON.stringify(payload.user)); setUser(payload.user); return null } catch { return 'Unable to reach the ManuFit server. Please try again.' } }
  function logout() { localStorage.removeItem('manufit-token'); localStorage.removeItem('manufit-user'); setUser(null) }
  async function changePassword(password: string) { const response = await fetch(`${API}/auth/change-password`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ password }) }); const data = await response.json(); if (!response.ok) return data.error ?? 'Unable to update password'; const nextUser = { ...user, mustChangePassword: false } as User; localStorage.setItem('manufit-user', JSON.stringify(nextUser)); setUser(nextUser); return null }
  async function updateProfile(profile: { name: string; goal: string; age: number | string; gender: string }) { const response = await fetch(`${API}/profile`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify(profile) }); const data = await response.json(); return response.ok ? null : data.error ?? 'Unable to update your profile' }
  async function getDashboard(clientId?: number) { const query = clientId ? `?clientId=${clientId}` : ''; const response = await fetch(`${API}/dashboard${query}`, { headers: authHeaders() }); if (!response.ok) throw new Error((await response.json()).error); return response.json() as Promise<DashboardData> }
  return <AuthContext.Provider value={{ user, loading, login, register, logout, changePassword, updateProfile, getDashboard }}>{children}</AuthContext.Provider>
}
export function useAuth() { const context = useContext(AuthContext); if (!context) throw new Error('useAuth must be used inside AuthProvider'); return context }

export function Login() {
  const { login } = useAuth(); const [method, setMethod] = useState<'email' | 'phone'>('email'); const [contact, setContact] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [devMode, setDevMode] = useState(false)
  useEffect(() => { fetch(`${API}/auth/dev-mode`).then((response) => response.json()).then((data) => setDevMode(Boolean(data.enabled))).catch(() => setDevMode(false)) }, [])
  async function devLogin(role: 'client' | 'trainer' | 'owner') {
    setBusy(true); setError('')
    try {
      const response = await fetch(`${API}/auth/dev-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) })
      const data = await response.json()
      if (!response.ok) { setError(data.error ?? 'Development login failed'); setBusy(false); return }
      localStorage.setItem('manufit-token', data.token); localStorage.setItem('manufit-user', JSON.stringify(data.user))
      window.location.assign(role === 'client' ? '/daily-checkin' : '/dashboard')
    } catch { setError('Unable to reach the ManuFit server. Start the API and try again.'); setBusy(false) }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    const message = await login(contact);
    if (message) {
      setError(message);
      setBusy(false);
      return;
    }
    const currentUser = JSON.parse(localStorage.getItem('manufit-user') ?? 'null') as User | null;
    window.location.assign(currentUser?.role === 'owner' || currentUser?.role === 'trainer' ? '/dashboard' : '/daily-checkin');
  }
  return <main className="auth-page"><section className="auth-panel"><div className="auth-brand"><span className="mf-logo-mark auth-logo-mark" aria-hidden="true" /><span>ManuFit</span></div><p className="eyebrow"><span className="eyebrow-dot" /> YOUR TRAINING ROOM</p><h1>Progress, made personal.</h1><p className="auth-intro">Sign in with the contact method you used to register.</p><form onSubmit={submit}><div className="auth-toggle" role="group" aria-label="Contact method"><button type="button" className={method === 'email' ? 'active' : ''} onClick={() => { setMethod('email'); setContact('') }}>Email</button><button type="button" className={method === 'phone' ? 'active' : ''} onClick={() => { setMethod('phone'); setContact('') }}>Phone</button></div><label>{method === 'email' ? 'Email' : 'Phone'}<input type={method === 'email' ? 'email' : 'text'} value={contact} onChange={(event) => setContact(event.target.value)} required autoComplete={method === 'email' ? 'email' : 'tel'} /></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'SIGNING IN...' : 'SIGN IN'} <span>→</span></button></form><p className="auth-note">New clients can <a href="/register">register here</a>.</p>{devMode && <div className="dev-mode-panel" role="group" aria-label="Development Mode login"><strong>DEVELOPMENT MODE</strong><span>No password needed. Uses dev-only accounts and is disabled in production.</span><div><button type="button" disabled={busy} onClick={() => devLogin('client')}>CLIENT</button><button type="button" disabled={busy} onClick={() => devLogin('trainer')}>TRAINER</button><button type="button" disabled={busy} onClick={() => devLogin('owner')}>OWNER</button></div></div>}</section></main>
}

export function RegisterPage() {
  const { register } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', phone: '', dateOfBirth: '', gender: '', goals: [] as string[], weight: '', height: '', activityLevel: '', medicalConditions: '', injuries: '', medication: 'No', allergies: 'No', notes: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }))
  const toggleGoal = (goal: string) => setForm((current) => ({ ...current, goals: current.goals.includes(goal) ? current.goals.filter((item) => item !== goal) : [...current.goals, goal] }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!form.email.trim() && !form.phone.trim()) {
      setError('Enter an email address or phone number so you can sign in later.')
      return
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    if (Number(form.weight) < 1 || Number(form.weight) > 500 || Number(form.height) < 50 || Number(form.height) > 260) {
      setError('Enter a weight between 1 and 500 kg and a height between 50 and 260 cm.')
      return
    }
    setBusy(true)
    const message = await register({ ...form, email: form.email.trim(), phone: form.phone.trim(), weight: Number(form.weight), height: Number(form.height) })
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    window.location.assign('/daily-checkin')
  }

  const goals = [['Fat Loss', '⚖'], ['Muscle Gain', '🏋'], ['Maintain Weight', '▣'], ['Improve Fitness', '🏃'], ['Improve Strength', '▥'], ['General Health', '♥']]
  const activities = [
    ['Sedentary', '🪑', 'Mostly sitting throughout the day'],
    ['Lightly Active', '🚶', 'Some walking and everyday movement'],
    ['Moderately Active', '🏃', 'Regular walking or physical activity'],
    ['Very Active', '🏃‍♂️', 'Frequent exercise or an active routine'],
    ['Extremely Active', '⛰', 'Intense training or physically demanding work'],
  ]
  const selectButton = (field: 'gender' | 'activityLevel', value: string, symbol: string, label: string) => <button type="button" key={value} className={`registration-choice ${form[field] === value ? 'selected' : ''}`} aria-pressed={form[field] === value} onClick={() => update(field, value)}><span className="registration-choice-symbol">{symbol}</span>{label}</button>

  return <main className="registration-page">
    <aside className="registration-hero" role="img" aria-label="Small Steps. Big Results. ManuFit fitness coaching and mountain scenery." />
    <div className="registration-main">
      <div className="registration-topbar"><span>Already have an account?</span><a href="/login">Login</a></div>
      <form className="registration-panel" onSubmit={submit} noValidate>
        <h1>Create Your Account</h1>
        <p className="registration-intro">Join ManuFit and take the first step towards a healthier, stronger you.</p>
        <div className="registration-steps" aria-label="Registration steps">
          <div className="registration-step active"><span>1</span><span>Your Details</span></div><i />
          <div className="registration-step"><span>2</span><span>Goals &amp; Activity</span></div><i />
          <div className="registration-step"><span>3</span><span>Health &amp; Safety</span></div>
        </div>

        <section className="registration-section">
          <div className="registration-section-head"><span className="registration-section-icon">♟</span><div><h2>1. Your Details</h2><p>Let's start with some basic information.</p></div></div>
          <div className="registration-fields">
            <div className="registration-field"><label htmlFor="registration-name">Full Name <b>*</b></label><input id="registration-name" autoComplete="name" placeholder="Enter your full name" value={form.name} onChange={(event) => update('name', event.target.value)} required /></div>
            <div className="registration-field"><label htmlFor="registration-email">Email {!form.phone.trim() && <b>*</b>}</label><input id="registration-email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(event) => update('email', event.target.value)} /></div>
            <div className="registration-field"><label htmlFor="registration-phone">Phone Number {!form.email.trim() ? <b>*</b> : form.phone.trim() ? <span>(optional)</span> : null}</label><div className="registration-phone"><span>🇮🇳　⌄　+91</span><input id="registration-phone" type="tel" autoComplete="tel-national" placeholder="Enter phone number" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></div></div>
            <div className="registration-field"><label htmlFor="registration-dob">Date of Birth <span>(optional)</span></label><input id="registration-dob" type="date" autoComplete="bday" value={form.dateOfBirth} onChange={(event) => update('dateOfBirth', event.target.value)} /></div>
            <div className="registration-field registration-wide"><span className="registration-label">Gender <b>*</b></span><div className="registration-gender" role="group" aria-label="Gender">{selectButton('gender', 'Male', '♂', 'Male')}{selectButton('gender', 'Female', '♀', 'Female')}{selectButton('gender', 'Other', '♟', 'Other')}</div></div>
          </div>
        </section>

        <section className="registration-section">
          <div className="registration-section-head"><span className="registration-section-icon">◎</span><div><h2>2. Your Goals</h2><p>What would you like to focus on? You can choose more than one.</p></div></div>
          <div className="registration-goals" role="group" aria-label="Choose one or more goals">{goals.map(([label, symbol]) => <button type="button" key={label} aria-pressed={form.goals.includes(label)} className={`registration-choice registration-goal ${form.goals.includes(label) ? 'selected' : ''}`} onClick={() => toggleGoal(label)}><span className="registration-goal-symbol">{symbol}</span>{label}</button>)}</div>
          <div className="registration-fields registration-measures">
            <div className="registration-field"><label htmlFor="registration-weight">Current Weight <b>*</b></label><input id="registration-weight" type="number" min="1" max="500" step="0.1" placeholder="e.g. 70 kg" value={form.weight} onChange={(event) => update('weight', event.target.value)} required /></div>
            <div className="registration-field"><label htmlFor="registration-height">Height <b>*</b></label><input id="registration-height" type="number" min="50" max="260" step="0.1" placeholder="e.g. 170 cm" value={form.height} onChange={(event) => update('height', event.target.value)} required /></div>
          </div>
        </section>

        <section className="registration-section">
          <div className="registration-section-head"><span className="registration-section-icon">🏃</span><div><h2>3. Your Current Activity Level</h2><p>Choose the option that best describes your typical day.</p></div></div>
          <div className="registration-activity" role="group" aria-label="Current activity level">{activities.map(([label, symbol, detail]) => <button type="button" key={label} aria-pressed={form.activityLevel === label} className={`registration-choice registration-activity-choice ${form.activityLevel === label ? 'selected' : ''}`} onClick={() => update('activityLevel', label)}><span className="registration-activity-symbol">{symbol}</span><strong>{label}</strong><small>{detail}</small></button>)}</div>
        </section>

        <section className="registration-section">
          <div className="registration-section-head"><span className="registration-section-icon safety">♥</span><div><h2>4. Health &amp; Safety</h2><p>This helps us keep you safe and provide the right guidance.</p></div></div>
          <div className="registration-fields">
            <div className="registration-field"><label htmlFor="registration-conditions">Any medical conditions? <span>(optional)</span></label><select id="registration-conditions" value={form.medicalConditions} onChange={(event) => update('medicalConditions', event.target.value)}><option value="">Select (or None)</option><option>None</option><option>Diabetes</option><option>High blood pressure</option><option>Heart condition</option><option>Other</option><option>Prefer not to say</option></select></div>
            <div className="registration-field"><label htmlFor="registration-injuries">Any injuries or physical limitations? <span>(optional)</span></label><select id="registration-injuries" value={form.injuries} onChange={(event) => update('injuries', event.target.value)}><option value="">Select (or None)</option><option>None</option><option>Back or neck</option><option>Knee or hip</option><option>Shoulder or arm</option><option>Other</option><option>Prefer not to say</option></select></div>
            <fieldset className="registration-field"><legend>Are you currently taking any medication?</legend><div className="registration-radios">{['No', 'Yes'].map((value) => <label key={value}><input type="radio" name="medication" value={value} checked={form.medication === value} onChange={() => update('medication', value)} />{value}</label>)}</div></fieldset>
            <fieldset className="registration-field"><legend>Any food allergies or intolerances?</legend><div className="registration-radios">{['No', 'Yes', 'Not sure'].map((value) => <label key={value}><input type="radio" name="allergies" value={value} checked={form.allergies === value} onChange={() => update('allergies', value)} />{value}</label>)}</div></fieldset>
            <div className="registration-field registration-wide"><label htmlFor="registration-notes">Anything else we should know? <span>(optional)</span></label><textarea id="registration-notes" className="registration-notes" placeholder="Preferences, previous experience, or anything that could help your coach." value={form.notes} onChange={(event) => update('notes', event.target.value)} /></div>
          </div>
        </section>
        {error && <p className="registration-error" role="alert">{error}</p>}
        <button className="registration-submit" type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Create Account　 →'}</button>
        <p className="registration-legal">🔒 By creating an account, you agree to our <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>. No password is needed to get started.</p>
      </form>
    </div>
  </main>
}

export function LegacyRegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', goal: '', age: '', gender: 'Prefer not to say' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    setError('');
    const message = await register({ email: form.email, phone: form.phone });
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    window.location.assign('/dashboard');
  }

  return <main className="auth-page"><section className="auth-panel" style={{ maxWidth: 640, width: '100%' }}><div className="auth-mark">MF<span>•</span></div><p className="eyebrow"><span className="eyebrow-dot" /> JOIN MANUFIT</p><h1>Create your client account.</h1><p className="auth-intro">Start tracking your progress with a private, client-only dashboard.</p><form onSubmit={submit}><div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}><label style={{ gridColumn: 'span 2' }}>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label><label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label><label>Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required /></label><label>Age<input type="number" min={10} max={120} value={form.age} onChange={(event) => setForm({ ...form, age: event.target.value })} /></label><label>Gender<select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></label><label style={{ gridColumn: 'span 2' }}>Goal<input value={form.goal} onChange={(event) => setForm({ ...form, goal: event.target.value })} placeholder="Main fitness goal" /></label><label>Password<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label><label>Confirm password<input type="password" value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} required /></label></div>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'} <span>→</span></button></form><p className="auth-note">Already have an account? <a href="/login">Log in</a>.</p></section></main>
}

function PasswordChange() { const { changePassword, logout } = useAuth(); const [password, setPassword] = useState(''); const [error, setError] = useState(''); async function submit(event: FormEvent) { event.preventDefault(); const message = await changePassword(password); if (message) setError(message) }; return <div className="password-card"><p className="eyebrow"><span className="eyebrow-dot" /> FIRST LOGIN</p><h2>Choose your private password.</h2><p>Your temporary password worked. Set a new one before entering your training room.</p><form onSubmit={submit}><input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required />{error && <p className="auth-error">{error}</p>}<button className="auth-submit">UPDATE PASSWORD <span>→</span></button></form><button className="text-button" onClick={logout}>Sign out</button></div> }

export function ProtectedApp() {
  const { user } = useAuth()
  if (user?.mustChangePassword) return <main className="dashboard-page"><PasswordChange /></main>
  if ((user?.role === 'owner' || user?.role === 'trainer') && (window.location.pathname === '/trainer/clients' || window.location.pathname === '/admin/clients')) return <TrainerClients />
  if ((user?.role === 'owner' || user?.role === 'trainer') && window.location.pathname.startsWith('/admin/clients/')) return <TrainerClientDetailPage />
  if ((user?.role === 'owner' || user?.role === 'trainer') && (window.location.pathname === '/trainer/daily-checkins' || window.location.pathname === '/trainer/daily-checkin')) return <TrainerDailyCheckIns />
  if (window.location.pathname === '/report') return <MonthlyReportView />
  return <Dashboard />
}

function Dashboard() {
  const { user, logout, getDashboard } = useAuth(); const roomId = Number(new URLSearchParams(window.location.search).get('clientId')) || undefined; const [data, setData] = useState<DashboardData | null>(null); const [error, setError] = useState(''); useEffect(() => { getDashboard(roomId).then(setData).catch((reason: Error) => setError(reason.message)) }, []); if (error) return <main className="dashboard-page"><p className="auth-error">{error}</p></main>; const isTrainerDashboard = (user?.role === 'trainer' || user?.role === 'owner') && !roomId; return <main className={`dashboard-page ${isTrainerDashboard ? 'trainer-dashboard-page' : ''}`}><header className="dashboard-header"><div><p className="eyebrow"><span className="eyebrow-dot" /> {user?.role === 'trainer' ? 'TRAINER CONSOLE' : 'YOUR TRAINING ROOM'}</p><h1>{isTrainerDashboard ? 'The people behind the progress.' : `Welcome back${data?.profile?.name ? `, ${data.profile.name}` : ''}.`}</h1>{isTrainerDashboard && <p className="dashboard-intro">A clear view of client rooms, check-ins, and the next useful action.</p>}</div><button className="text-button" onClick={logout}>Sign out</button></header>{isTrainerDashboard ? <TrainerHome /> : <ClientHome data={data} roomId={roomId} />}</main>
}
function ClientHome({ data, roomId }: { data: DashboardData | null; roomId?: number }) { return <ClientProfileDashboard data={data} roomId={roomId} /> }
function TrainerHome() { return <div className="dashboard-grid"><section className="dashboard-card profile-card"><span className="card-kicker">CLIENT DIRECTORY</span><h2>Client rooms</h2><p>Private profiles and progress, all in one place.</p><a href="/admin/clients">Open client directory →</a></section><section className="dashboard-card"><span className="card-kicker">QUICK ADD</span><p>Create a client account, then hand over their temporary password securely.</p><a href="/admin/clients">Add a client →</a></section></div> }

function TrainerDailyCheckIns() {
  const [dashboard, setDashboard] = useState<TrainerDailyDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDate, setSelectedDate] = useState(getToday())
  const [filter, setFilter] = useState<'all' | 'checkedIn' | 'notCheckedIn'>('all')

  useEffect(() => {
    const controller = new AbortController()
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}` }

    async function loadDashboard() {
      setLoading(true)
      setError('')
      try {
        const response = await fetch(`${API}/trainer/dashboard?date=${selectedDate}`, { headers, signal: controller.signal })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error ?? 'Unable to load daily check-ins.')
        setDashboard(payload as TrainerDailyDashboard)
      } catch (reason) {
        if (!controller.signal.aborted) {
          setDashboard(null)
          setError(reason instanceof Error ? reason.message : 'Unable to load daily check-ins.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadDashboard()
    return () => controller.abort()
  }, [selectedDate])

  const clients = dashboard?.checkins ?? []
  const checkedInCount = dashboard?.checkedIn ?? 0
  const notCheckedInCount = clients.length - checkedInCount
  const visibleClients = filterDailyCheckIns(clients, filter)

  const renderMood = (kind: 'portion' | 'sleep' | 'workout' | 'stress', value: string | number | null) => {
    const mood = classifyDailyCheckInMood(kind, value)
    if (mood === 'empty') return <span className="daily-checkin-dash" aria-label="Not recorded">—</span>
    const MoodIcon = mood === 'good' ? FiSmile : mood === 'mid' ? FiMeh : FiFrown
    const label = kind === 'sleep' ? `${value} hours` : String(value)
    return <span className={`daily-checkin-mood ${mood}`} title={label} aria-label={label}><MoodIcon aria-hidden="true" /></span>
  }

  return <main className="dashboard-page trainer-daily-checkins-page">
    <section className="daily-checkins-panel" aria-label="Daily client check-ins">
      <div className="daily-checkins-toolbar">
        <label className="daily-checkins-date">
          <span className="visually-hidden">Select check-in date</span>
          <input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || getToday())} />
        </label>
      </div>
      <div className="daily-checkins-tabs" role="tablist" aria-label="Filter clients by check-in status">
        <button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All Clients ({dashboard?.totalClients ?? 0})</button>
        <button type="button" role="tab" aria-selected={filter === 'checkedIn'} className={filter === 'checkedIn' ? 'active' : ''} onClick={() => setFilter('checkedIn')}>Checked in ({checkedInCount})</button>
        <button type="button" role="tab" aria-selected={filter === 'notCheckedIn'} className={filter === 'notCheckedIn' ? 'active' : ''} onClick={() => setFilter('notCheckedIn')}>Not Checked in ({notCheckedInCount})</button>
      </div>
      {error ? <p className="daily-checkins-message" role="alert">{error}</p> : loading ? <p className="daily-checkins-message" role="status">Loading check-ins…</p> : clients.length === 0 ? (
        <div className="daily-checkins-empty">
          <span className="daily-checkins-empty-icon"><FiUsers aria-hidden="true" /></span>
          <h2>No client check-ins yet</h2>
          <p>Real client activity will appear here when clients join ManuFit and start checking in.</p>
          <a href="/trainer/clients">Open client directory</a>
        </div>
      ) : visibleClients.length === 0 ? (
        <div className="daily-checkins-empty daily-checkins-filter-empty">
          <h2>No matching clients</h2>
          <p>There are no clients in this check-in category for the selected date.</p>
        </div>
      ) : (
        <div className="daily-checkins-table-wrap" role="region" aria-label="Client check-in table" tabIndex={0}>
          <table className="daily-checkins-table">
            <thead><tr><th scope="col">Client</th><th scope="col">Portion</th><th scope="col">Sleep</th><th scope="col">Workout</th><th scope="col">Stress</th><th scope="col">Checked in</th></tr></thead>
            <tbody>{visibleClients.map((client) => {
              const name = client.name?.trim() || client.email || 'Name unavailable'
              const initials = name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()
              return <tr key={client.client_id}>
                <td><a className="daily-checkins-client" href={`/admin/clients/${client.client_id}`}><span className="daily-checkins-avatar" aria-hidden="true">{initials || '—'}</span><strong>{name}</strong></a></td>
                <td>{renderMood('portion', client.portion)}</td>
                <td>{renderMood('sleep', client.sleep_hours)}</td>
                <td>{renderMood('workout', client.workout_status)}</td>
                <td>{renderMood('stress', client.stress_level)}</td>
                <td>{client.date ? <span className="daily-checkins-status complete"><FiCheck aria-hidden="true" />Checked in</span> : <span className="daily-checkins-status pending">Not checked in</span>}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  </main>
}

function TrainerClients() {
  const [clients, setClients] = useState<ClientEntry[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [form, setForm] = useState({ name: '', email: '', password: '', goal: '' });
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' };

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`${API}/trainer/clients`, { headers });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? 'Unable to load clients.');
      setClients((payload.clients ?? []) as ClientEntry[]);
      setLoadError('');
    } catch (reason) {
      setClients([]);
      setLoadError(reason instanceof Error ? reason.message : 'Unable to load clients.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load() }, [])

  async function add(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`${API}/trainer/clients`, { method: 'POST', headers, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Unable to create client.');
      setMessage('Client account created.');
      setMessageIsError(false);
      setForm({ name: '', email: '', password: '', goal: '' });
      setShowAddForm(false);
      await load();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Unable to create client.');
      setMessageIsError(true);
    } finally {
      setSaving(false);
    }
  }

  async function reset(id: number) {
    const password = window.prompt('Set a temporary password (8+ characters):');
    if (!password) return;
    setMessage('');
    try {
      const response = await fetch(`${API}/trainer/clients/${id}/reset-password`, { method: 'POST', headers, body: JSON.stringify({ password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Unable to reset password.');
      setMessage('Temporary password reset.');
      setMessageIsError(false);
      await load();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Unable to reset password.');
      setMessageIsError(true);
    }
  }

  const filteredClients = clients.filter((client) => {
    const matchesSearch = `${client.name ?? ''} ${client.email ?? ''} ${client.goal ?? ''}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesStatus = statusFilter === 'All Clients' || statusFilter === 'Active';
    return matchesSearch && matchesStatus;
  });

  return <>
    <main className="dashboard-page client-directory-page">
      <section className="client-directory-panel">
        <div className="clients-panel-head">
          <h2>Clients ({clients.length})</h2>
          <button type="button" className="clients-add-button" onClick={() => { setMessage(''); setShowAddForm(true) }}>＋ Add Client</button>
        </div>
        <div className="clients-filters">
          <label className="clients-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search clients" placeholder="Search clients..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <select aria-label="Filter clients by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option>Active</option>
            <option>All Clients</option>
            <option>Inactive</option>
          </select>
        </div>
        {message && (!messageIsError || !showAddForm) && <p className={`clients-feedback ${messageIsError ? 'error' : 'success'}`} role={messageIsError ? 'alert' : 'status'}>{message}</p>}
        {loadError ? <p className="clients-load-error" role="alert">{loadError}</p> : loading ? <p className="clients-load-state">Loading clients...</p> : <div className="clients-table-wrap">
          <table className="clients-table">
            <thead><tr><th>Name</th><th>Status</th><th>Goal</th><th>Joined</th><th>Habit Score</th><th>View</th></tr></thead>
            <tbody>
              {filteredClients.length ? filteredClients.map((client) => {
                const name = client.name?.trim() || 'Name unavailable';
                const initials = name === 'Name unavailable' ? '—' : name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
                const score = typeof client.habitScore === 'number' && Number.isFinite(client.habitScore) ? Math.round(client.habitScore <= 1 ? client.habitScore * 100 : client.habitScore) : null;
                return <tr key={client.id}>
                  <td data-label="Name"><span className="client-person"><span className="client-list-avatar">{initials}</span><span>{name}</span></span></td>
                  <td data-label="Status"><span className="clients-status active">Active</span></td>
                  <td data-label="Goal">{client.goal?.trim() || '—'}</td>
                  <td data-label="Joined">{formatClientJoined(client.createdAt ?? client.created_at)}</td>
                  <td data-label="Habit Score"><span className={`clients-score${score !== null && score < 70 ? ' low' : ''}`}>{score ?? '—'}</span></td>
                  <td data-label="View" className="clients-view-cell"><div className="clients-row-actions">
                    <a className="client-view-button" href={`/admin/clients/${client.id}`} aria-label={`View ${name}`}>View</a>
                    <button type="button" className="client-reset-button" onClick={() => { void reset(client.id) }}>Reset password</button>
                  </div></td>
                </tr>;
              }) : <tr><td className="clients-empty" colSpan={6}>{statusFilter === 'Inactive' ? 'No inactive clients are recorded.' : 'No clients match your search.'}</td></tr>}
            </tbody>
          </table>
        </div>}
      </section>
    </main>
    {showAddForm && <div className="clients-dialog-backdrop">
      <section className="clients-dialog" role="dialog" aria-modal="true" aria-labelledby="clients-dialog-title">
        <div className="clients-dialog-head"><div><span className="card-kicker">NEW CLIENT</span><h2 id="clients-dialog-title">Add a client</h2></div><button type="button" className="clients-dialog-cancel" onClick={() => setShowAddForm(false)}>Cancel</button></div>
        <form onSubmit={add} className="clients-create-form">
          <label>Client name<input autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label>Client email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
          <label>Temporary password<input type="password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label>
          <label>Goal <span>(optional)</span><input value={form.goal} onChange={(event) => setForm({ ...form, goal: event.target.value })} /></label>
          {messageIsError && message && <p className="clients-feedback error" role="alert">{message}</p>}
          <button type="submit" className="clients-add-button" disabled={saving}>{saving ? 'Creating...' : 'Create Client'}</button>
        </form>
      </section>
    </div>}
  </>;
}

function TrainerClientDetailPage() {
  const { getDashboard } = useAuth();
  const clientId = Number(window.location.pathname.split('/').filter(Boolean).pop());
  const [client, setClient] = useState<ClientEntry | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [rangeKey, setRangeKey] = useState<RangeKey>('thisMonth');
  const [customStart, setCustomStart] = useState(getToday());
  const [customEnd, setCustomEnd] = useState(getToday());

  useEffect(() => {
    if (!clientId) return
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' }
    fetch(`${API}/trainer/clients`, { headers })
      .then((response) => response.json())
      .then((payload) => setClient((payload.clients ?? []).find((entry: ClientEntry) => Number(entry.id) === clientId) ?? null))
      .catch(() => setClient(null))

    getDashboard(clientId)
      .then((data) => setDashboard(data))
      .catch(() => setDashboard(null))
  }, [clientId, getDashboard])

  const { start, end } = computeDateRange(rangeKey, customStart, customEnd)
  const filteredDaily = (dashboard?.daily ?? []).filter((record: any) => record.date >= start && record.date <= end)
  const filteredMonthly = (dashboard?.monthly ?? []).filter((record: any) => record.date >= start && record.date <= end)
  const totalRangeDays = getRangeDays(start, end).length
  const activeDays = new Set(filteredDaily.map((record: any) => record.date)).size
  const adherence = totalRangeDays ? Math.round((activeDays / totalRangeDays) * 100) : 0
  const completedWorkouts = filteredDaily.filter((record: any) => record.training === 'Completed').length
  const workoutRate = filteredDaily.length ? Math.round((completedWorkouts / filteredDaily.length) * 100) : 0
  const averageSleep = filteredDaily.length ? filteredDaily.reduce((sum: number, record: any) => sum + parseSleepHours(record.sleep), 0) / filteredDaily.length : 0
  const averageStress = filteredDaily.length ? filteredDaily.reduce((sum: number, record: any) => sum + parseStressScore(record.stress), 0) / filteredDaily.length : 0
  const chartData = [...filteredMonthly].reverse().map((entry: any) => ({ date: formatDate(entry.date).replace(/, \d{4}/, ''), weight: entry.weight, waist: entry.waist }))

  const openReport = () => {
    const params = new URLSearchParams({ clientId: String(clientId), start, end, name: client?.name ?? 'Client' })
    window.open(`/report?${params.toString()}`, '_blank', 'noopener,noreferrer')
  }

  if (!client || !dashboard) return <main className="dashboard-page"><p className="auth-error">Loading client profile…</p></main>

  return <main className="dashboard-page client-detail-page"><header className="dashboard-header client-detail-header"><div><p className="eyebrow"><span className="eyebrow-dot" /> CLIENT DETAIL</p><h1>{client.name}</h1><p className="client-summary">{dashboard.profile?.goal || 'No goal set yet.'}</p></div><div className="client-header-meta"><span>Joined {client.created_at ? formatDate(client.created_at.slice(0, 10)) : 'Recently'}</span><button type="button" className="client-view-button" onClick={openReport}>Generate Monthly Report</button></div></header><section className="client-detail-card"><div className="date-range-controls"><button type="button" className={rangeKey === 'thisMonth' ? 'range-pill active' : 'range-pill'} onClick={() => setRangeKey('thisMonth')}>This month</button><button type="button" className={rangeKey === 'last30' ? 'range-pill active' : 'range-pill'} onClick={() => setRangeKey('last30')}>Last 30 days</button><button type="button" className={rangeKey === 'custom' ? 'range-pill active' : 'range-pill'} onClick={() => setRangeKey('custom')}>Custom range</button></div>{rangeKey === 'custom' && <div className="custom-range-row"><label>Start<input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} /></label><label>End<input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} /></label></div>}<div className="summary-grid"><div className="summary-card"><span>Adherence</span><strong>{adherence}%</strong><small>{activeDays} logged days / {totalRangeDays} days</small></div><div className="summary-card"><span>Workout completion</span><strong>{workoutRate}%</strong><small>{completedWorkouts} completed</small></div><div className="summary-card"><span>Avg sleep</span><strong>{averageSleep.toFixed(1)}h</strong><small>Across {filteredDaily.length || 0} entries</small></div><div className="summary-card"><span>Avg stress</span><strong>{averageStress ? averageStress.toFixed(1) : '0.0'}</strong><small>1 = low • 3 = high</small></div></div></section><section className="client-detail-card"><div className="section-header"><h2>Daily history</h2><span>{filteredDaily.length} entries</span></div>{filteredDaily.length ? <div className="history-table-wrap"><table><thead><tr><th>Date</th><th>Food</th><th>Sleep</th><th>Stress</th><th>Training</th></tr></thead><tbody>{filteredDaily.map((record: any) => <tr key={record.date}><td>{formatDate(record.date)}</td><td>{record.food}</td><td>{record.sleep}</td><td>{record.stress}</td><td><span className={`training-badge ${record.training === 'Completed' ? 'success' : record.training === 'Not completed' ? 'danger' : 'neutral'}`}>{record.training}</span></td></tr>)}</tbody></table></div> : <p className="empty-history">No daily check-ins in the selected range.</p>}</section><section className="client-detail-card"><div className="section-header"><h2>Monthly tracking</h2><span>{filteredMonthly.length} entries</span></div>{filteredMonthly.length ? <><div className="chart-wrap chart-panel"><ResponsiveContainer width="100%" height={280}><LineChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}><CartesianGrid stroke="#ece7f2" strokeDasharray="3 3" /><XAxis dataKey="date" stroke="#8b8194" /><YAxis stroke="#8b8194" /><Tooltip /><Legend /><Line type="monotone" dataKey="weight" name="Weight" stroke="#e26f45" strokeWidth={3} dot={{ r: 4 }} /><Line type="monotone" dataKey="waist" name="Waist" stroke="#7656a8" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div><div className="history-table-wrap"><table><thead><tr><th>Date</th><th>Weight</th><th>Waist</th><th>Measurements</th><th>Photos</th></tr></thead><tbody>{filteredMonthly.map((entry: any) => <tr key={entry.date}><td>{formatDate(entry.date)}</td><td>{entry.weight} {entry.weight_unit}</td><td>{entry.waist} {entry.waist_unit}</td><td>{[entry.chest, entry.hips, entry.arms, entry.thighs].filter((value) => value !== null && value !== undefined).length ? [entry.chest && `Chest ${entry.chest}`, entry.hips && `Hips ${entry.hips}`, entry.arms && `Arms ${entry.arms}`, entry.thighs && `Thighs ${entry.thighs}`].filter(Boolean).join(' · ') : '—'}</td><td>{entry.photos?.length ? <div className="thumbnail-list">{entry.photos.map((photo: any) => <img key={`${entry.date}-${photo.label}`} src={photo.file_ref} alt={`${photo.label} progress`} />)}</div> : '—'}</td></tr>)}</tbody></table></div></> : <p className="empty-history">No monthly measurements in the selected range.</p>}</section></main>
}

export function MonthlyReportView() {
  const params = new URLSearchParams(window.location.search)
  const selectedClientId = Number(params.get('clientId'))
  const startDate = params.get('start') || getToday()
  const endDate = params.get('end') || getToday()
  const [client, setClient] = useState<ClientEntry | null>(null)
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)

  useEffect(() => {
    if (!selectedClientId) return
    const headers = { Authorization: `Bearer ${localStorage.getItem('manufit-token') ?? ''}`, 'Content-Type': 'application/json' }
    fetch(`${API}/trainer/clients`, { headers })
      .then((response) => response.json())
      .then((payload) => setClient((payload.clients ?? []).find((entry: ClientEntry) => Number(entry.id) === selectedClientId) ?? null))
      .catch(() => setClient(null))
    fetch(`${API}/dashboard?clientId=${selectedClientId}`, { headers })
      .then((response) => response.json())
      .then((data) => setDashboard(data))
      .catch(() => setDashboard(null))
  }, [selectedClientId])

  const filteredDaily = (dashboard?.daily ?? []).filter((record: any) => record.date >= startDate && record.date <= endDate)
  const filteredMonthly = (dashboard?.monthly ?? []).filter((record: any) => record.date >= startDate && record.date <= endDate)
  const rangeDays = getRangeDays(startDate, endDate).length
  const activeDays = new Set(filteredDaily.map((record: any) => record.date)).size
  const adherence = rangeDays ? Math.round((activeDays / rangeDays) * 100) : 0
  const workoutRate = filteredDaily.length ? Math.round((filteredDaily.filter((record: any) => record.training === 'Completed').length / filteredDaily.length) * 100) : 0
  const averageSleep = filteredDaily.length ? (filteredDaily.reduce((sum: number, record: any) => sum + parseSleepHours(record.sleep), 0) / filteredDaily.length).toFixed(1) : '0.0'
  const averageStress = filteredDaily.length ? (filteredDaily.reduce((sum: number, record: any) => sum + parseStressScore(record.stress), 0) / filteredDaily.length).toFixed(1) : '0.0'

  return <main className="report-view"><div className="report-page"><header className="report-header"><div><p className="eyebrow"><span className="eyebrow-dot" /> MONTHLY PROGRESS REPORT</p><h1>{client?.name ?? 'Client'} Progress Summary</h1></div><button type="button" className="client-view-button" onClick={() => window.print()}>Print / Save PDF</button></header><div className="report-meta"><span>{formatDate(startDate)} – {formatDate(endDate)}</span><span>{dashboard?.profile?.goal || 'No goal set yet.'}</span></div><section className="report-grid"><div className="summary-card"><span>Adherence</span><strong>{adherence}%</strong></div><div className="summary-card"><span>Workout completion</span><strong>{workoutRate}%</strong></div><div className="summary-card"><span>Avg sleep</span><strong>{averageSleep}h</strong></div><div className="summary-card"><span>Avg stress</span><strong>{averageStress}</strong></div></section><section className="report-section"><h2>Daily check-ins</h2><table><thead><tr><th>Date</th><th>Food</th><th>Sleep</th><th>Stress</th><th>Training</th></tr></thead><tbody>{filteredDaily.length ? filteredDaily.map((record: any) => <tr key={record.date}><td>{formatDate(record.date)}</td><td>{record.food}</td><td>{record.sleep}</td><td>{record.stress}</td><td>{record.training}</td></tr>) : <tr><td colSpan={5}>No entries for this period.</td></tr>}</tbody></table></section><section className="report-section"><h2>Monthly measurements</h2><table><thead><tr><th>Date</th><th>Weight</th><th>Waist</th><th>Notes</th></tr></thead><tbody>{filteredMonthly.length ? filteredMonthly.map((entry: any) => <tr key={entry.date}><td>{formatDate(entry.date)}</td><td>{entry.weight} {entry.weight_unit}</td><td>{entry.waist} {entry.waist_unit}</td><td>{[entry.chest, entry.hips, entry.arms, entry.thighs].filter((value) => value !== null && value !== undefined).length ? [entry.chest && `Chest ${entry.chest}`, entry.hips && `Hips ${entry.hips}`, entry.arms && `Arms ${entry.arms}`, entry.thighs && `Thighs ${entry.thighs}`].filter(Boolean).join(' · ') : 'No extra measurements'}</td></tr>) : <tr><td colSpan={4}>No measurements logged for this period.</td></tr>}</tbody></table></section></div></main>
}
