import 'dotenv/config'
import cors from 'cors'
import express, { NextFunction, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { saveDailyTracking, validEnergy } from './dailyTracking'
import { progressPhotoExtension, saveMonthlyProgress, validMeasurement, validProgressDate } from './monthlyProgressStorage'

const app = express()
const db = new Database(path.join(path.dirname(fileURLToPath(import.meta.url)), 'manufit.db'))
const privateProgressPhotoDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'private', 'progress-photos')
const JWT_SECRET = process.env.JWT_SECRET ?? 'replace-this-secret-in-production'
const PORT = Number(process.env.API_PORT ?? 8787)
const DEV_EMAIL = (process.env.DEV_EMAIL ?? 'manulalmanoharan@gmail.com').toLowerCase()
const DEV_PASSWORD = process.env.DEV_PASSWORD ?? '123'

type Role = 'owner' | 'trainer' | 'client'
type AuthRequest = Request & { user?: { id: number; email: string; role: Role; clientId: number | null } }

app.use(cors({
  origin: (origin, callback) => {
    const allowedOrigins = new Set([
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      undefined,
    ])

    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true)
      return
    }

    callback(new Error(`CORS blocked for origin: ${origin}`))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json({ limit: '2mb' }))

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT COLLATE NOCASE,
    phone TEXT,
    password_hash TEXT,
    role TEXT NOT NULL CHECK(role IN ('owner', 'trainer', 'client')),
    client_id INTEGER,
    temp_password INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER UNIQUE NOT NULL,
    name TEXT NOT NULL,
    goal TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    age INTEGER,
    gender TEXT DEFAULT '',
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS client_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL,
    current_weight REAL,
    height REAL,
    target_weight REAL,
    primary_goal TEXT,
    activity_level TEXT,
    preferred_training_type TEXT,
    training_days_per_week INTEGER,
    typical_daily_routine TEXT,
    medical_conditions TEXT,
    injuries TEXT,
    medication TEXT,
    allergies TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS trainer_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS trainer_client_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trainer_id INTEGER NOT NULL,
    client_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(trainer_id, client_id),
    FOREIGN KEY(trainer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS daily_tracking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    food TEXT NOT NULL,
    sleep TEXT NOT NULL,
    stress TEXT NOT NULL,
    training TEXT NOT NULL,
    submitted_by TEXT NOT NULL DEFAULT 'Client',
    UNIQUE(client_id, date),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS daily_checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    portion TEXT,
    sleep_hours REAL,
    workout_status TEXT,
    stress_level TEXT,
    habit_score REAL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(client_id, date),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS monthly_tracking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    weight REAL NOT NULL,
    weight_unit TEXT NOT NULL,
    waist REAL NOT NULL,
    waist_unit TEXT NOT NULL,
    chest REAL,
    hips REAL,
    arms REAL,
    thighs REAL,
    photos TEXT NOT NULL DEFAULT '[]',
    UNIQUE(client_id, date),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS measurements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    weight REAL,
    waist REAL,
    body_fat REAL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(client_id, date),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS progress_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    view_type TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS trainer_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trainer_id INTEGER NOT NULL,
    client_id INTEGER NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(trainer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    trainer_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(client_id, trainer_id),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(trainer_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    message_text TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TEXT,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS message_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    attachment_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS checkin_reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    reminder_type TEXT NOT NULL,
    sent_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(client_id, date, reminder_type),
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    starts_at TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming',
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS progress_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(client_id) REFERENCES users(id) ON DELETE CASCADE
  );
`)

const userColumns = db.prepare('PRAGMA table_info(users)').all() as any[]
if (!userColumns.some((column) => column.name === 'phone')) db.exec('ALTER TABLE users ADD COLUMN phone TEXT')
if (userColumns.some((column) => (column.name === 'email' || column.name === 'password_hash') && column.notnull)) {
  db.pragma('foreign_keys = OFF')
  db.pragma('legacy_alter_table = ON')
  db.exec('ALTER TABLE users RENAME TO users_legacy')
  db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT COLLATE NOCASE, phone TEXT, password_hash TEXT, role TEXT NOT NULL CHECK(role IN ('trainer', 'client')), client_id INTEGER, temp_password INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
  db.exec('INSERT INTO users (id, email, password_hash, role, client_id, temp_password, created_at) SELECT id, email, password_hash, role, client_id, temp_password, created_at FROM users_legacy')
  db.exec('DROP TABLE users_legacy')
  db.pragma('legacy_alter_table = OFF')
  db.pragma('foreign_keys = ON')
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL AND email <> \'\'')
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique ON users(phone) WHERE phone IS NOT NULL AND phone <> \'\'')
const profileForeignKeys = db.prepare('PRAGMA foreign_key_list(profiles)').all() as Array<{ table: string }>
const hasLegacyUserReferences = profileForeignKeys.some((foreignKey) => foreignKey.table === 'users_old')
if (hasLegacyUserReferences) {
  db.exec(`CREATE TABLE IF NOT EXISTS users_old (id INTEGER PRIMARY KEY);
    INSERT OR IGNORE INTO users_old (id) SELECT id FROM users;
    CREATE TRIGGER IF NOT EXISTS users_legacy_mirror_insert AFTER INSERT ON users BEGIN
      INSERT OR IGNORE INTO users_old (id) VALUES (NEW.id);
    END;
    CREATE TRIGGER IF NOT EXISTS users_legacy_mirror_delete AFTER DELETE ON users BEGIN
      DELETE FROM users_old WHERE id = OLD.id;
    END;`)
}
const dailyTrackingColumns = db.prepare('PRAGMA table_info(daily_tracking)').all() as Array<{ name: string }>
if (!dailyTrackingColumns.some((column) => column.name === 'submitted_by')) {
  db.exec("ALTER TABLE daily_tracking ADD COLUMN submitted_by TEXT NOT NULL DEFAULT 'Client'")
}
if (!dailyTrackingColumns.some((column) => column.name === 'energy')) {
  db.exec('ALTER TABLE daily_tracking ADD COLUMN energy INTEGER CHECK (energy BETWEEN 1 AND 5)')
}
const monthlyTrackingColumns = db.prepare('PRAGMA table_info(monthly_tracking)').all() as Array<{ name: string }>
for (const column of ['calf', 'neck']) {
  if (!monthlyTrackingColumns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE monthly_tracking ADD COLUMN ${column} REAL`)
  }
}
db.exec(`INSERT OR IGNORE INTO daily_checkins (client_id, date, portion, sleep_hours, workout_status, stress_level, habit_score)
  SELECT client_id, date, food, CAST(sleep AS REAL), training, stress,
    ((CASE LOWER(food) WHEN 'good' THEN 1 WHEN 'partly' THEN 0.5 ELSE 0 END) +
     (CASE WHEN CAST(sleep AS REAL) >= 7 THEN 1 WHEN CAST(sleep AS REAL) >= 6 THEN 0.5 ELSE 0 END) +
     (CASE LOWER(training) WHEN 'completed' THEN 1 WHEN 'rest day' THEN 1 ELSE 0 END) +
     (CASE LOWER(stress) WHEN 'low' THEN 1 WHEN 'medium' THEN 0.5 ELSE 0 END)) / 4.0
  FROM daily_tracking`)

const profileColumns = db.prepare('PRAGMA table_info(profiles)').all() as any[]
for (const column of ['age', 'gender']) {
  if (!profileColumns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE profiles ADD COLUMN ${column} ${column === 'age' ? 'INTEGER' : "TEXT DEFAULT ''"}`)
  }
}
const clientProfileColumns = db.prepare('PRAGMA table_info(client_profiles)').all() as any[]
if (!clientProfileColumns.some((column) => column.name === 'date_of_birth')) db.exec('ALTER TABLE client_profiles ADD COLUMN date_of_birth TEXT')

const ownerEmail = (process.env.OWNER_EMAIL ?? 'owner@manufit.local').toLowerCase()
const ownerPassword = process.env.OWNER_PASSWORD ?? 'ChangeMe123!'
if (!db.prepare('SELECT id FROM users WHERE role = ?').get('owner')) {
  const result = db.prepare('INSERT INTO users (email, password_hash, role, client_id) VALUES (?, ?, ?, NULL)').run(ownerEmail, bcrypt.hashSync(ownerPassword, 12), 'owner')
  console.log(`Owner seeded: ${ownerEmail} / ${ownerPassword} (change via environment before production)`)
  void result
}

const trainerEmail = (process.env.TRAINER_EMAIL ?? 'trainer@manufit.local').toLowerCase()
const trainerPassword = process.env.TRAINER_PASSWORD ?? 'ChangeMe123!'
if (!db.prepare('SELECT id FROM users WHERE role = ?').get('trainer')) {
  const result = db.prepare('INSERT INTO users (email, password_hash, role, client_id) VALUES (?, ?, ?, NULL)').run(trainerEmail, bcrypt.hashSync(trainerPassword, 12), 'trainer')
  console.log(`Trainer seeded: ${trainerEmail} / ${trainerPassword} (change via environment before production)`)
  void result
}

if (!db.prepare('SELECT id FROM users WHERE email = ?').get(DEV_EMAIL)) {
  const result = db.prepare('INSERT INTO users (email, password_hash, role, client_id, temp_password) VALUES (?, ?, ?, NULL, 0)').run(DEV_EMAIL, bcrypt.hashSync(DEV_PASSWORD, 12), 'client')
  db.prepare('UPDATE users SET client_id = id WHERE id = ?').run(result.lastInsertRowid)
  db.prepare('INSERT INTO profiles (client_id, name, goal, phone) VALUES (?, ?, ?, ?)').run(result.lastInsertRowid, 'Dev Client', 'Development access', '0000000000')
  console.log(`Development user seeded: ${DEV_EMAIL} / ${DEV_PASSWORD}`)
  void result
}

function signUser(user: { id: number; email: string; role: Role; client_id: number | null }) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role, clientId: user.client_id }, JWT_SECRET, { expiresIn: '7d' })
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Authentication required' })
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: number; email: string; role: Role; clientId: number | null }
    req.user = { id: payload.sub, email: payload.email, role: payload.role, clientId: payload.clientId }
    return next()
  } catch { return res.status(401).json({ error: 'Session expired' }) }
}

function requireTrainer(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'trainer' && req.user?.role !== 'owner') return res.status(403).json({ error: 'Trainer access required' })
  return next()
}

function requireOwner(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'owner') return res.status(403).json({ error: 'Owner access required' })
  return next()
}

function scopedClientId(req: AuthRequest, requestedId?: string) {
  const ownClientId = req.user?.clientId ?? 0
  if (req.user?.role === 'owner') return Number(requestedId || ownClientId || 0)
  if (req.user?.role === 'trainer') return Number(requestedId || 0)
  if (requestedId && Number(requestedId) && Number(requestedId) !== ownClientId) return ownClientId
  return ownClientId
}

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body.name ?? '').trim()
  const email = String(req.body.email ?? '').trim().toLowerCase()
  const phone = String(req.body.phone ?? '').trim()
  const gender = String(req.body.gender ?? '').trim()
  const dateOfBirth = String(req.body.dateOfBirth ?? '').trim()
  const goals = Array.isArray(req.body.goals) ? req.body.goals.map((goal: unknown) => String(goal).trim()).filter(Boolean) : []
  const weight = Number(req.body.weight)
  const height = Number(req.body.height)
  const activityLevel = String(req.body.activityLevel ?? '').trim()
  const medicalConditions = String(req.body.medicalConditions ?? '').trim()
  const injuries = String(req.body.injuries ?? '').trim()
  const medication = String(req.body.medication ?? 'No').trim()
  const allergies = String(req.body.allergies ?? 'No').trim()
  const notes = String(req.body.notes ?? '').trim()

  if (!name || !gender) return res.status(400).json({ error: 'Full name and gender are required' })
  if (!email && !phone) return res.status(400).json({ error: 'Email or phone is required' })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address' })
  if (!goals.length || !Number.isFinite(weight) || weight < 1 || weight > 500 || !Number.isFinite(height) || height < 50 || height > 260 || !activityLevel) {
    return res.status(400).json({ error: 'Select at least one goal and activity level, and enter a valid weight and height' })
  }

  try {
    const createdUserId = db.transaction(() => {
      const existingUser = db.prepare('SELECT id FROM users WHERE (email IS NOT NULL AND email = ?) OR (phone IS NOT NULL AND phone = ?)').get(email || null, phone || null) as any
      if (existingUser) throw new Error('EMAIL_IN_USE')

      const user = db.prepare('INSERT INTO users (email, phone, password_hash, role, temp_password) VALUES (?, ?, NULL, ?, 0)').run(email || null, phone || null, 'client')
      const clientId = Number(user.lastInsertRowid)
      db.prepare('UPDATE users SET client_id = id WHERE id = ?').run(clientId)
      const goalSummary = goals.join(', ')
      const birthYear = dateOfBirth ? Number(dateOfBirth.slice(0, 4)) : 0
      const age = birthYear && Number.isFinite(birthYear) ? new Date().getFullYear() - birthYear : null
      db.prepare('INSERT INTO profiles (client_id, name, goal, phone, age, gender) VALUES (?, ?, ?, ?, ?, ?)').run(clientId, name, goalSummary, phone, age, gender)
      db.prepare(`INSERT INTO client_profiles (user_id, current_weight, height, primary_goal, activity_level, medical_conditions, injuries, medication, allergies, notes, date_of_birth)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(clientId, weight, height, goalSummary, activityLevel, medicalConditions, injuries, medication, allergies, notes, dateOfBirth || null)
      return clientId
    })()

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(createdUserId) as any
    return res.status(201).json({
      token: signUser(user),
      user: { id: user.id, email: user.email, phone: user.phone, role: user.role, clientId: user.client_id, mustChangePassword: false },
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_IN_USE') {
      return res.status(409).json({ error: 'That contact is already registered' })
    }
    return res.status(500).json({ error: 'Unable to create your account right now' })
  }
})

app.post('/api/auth/login', (req, res) => {
  const contact = String(req.body.contact ?? '').trim()
  if (!contact) return res.status(400).json({ error: 'Email or phone is required' })
  const normalizedContact = contact.toLowerCase()
  const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE OR phone = ?').get(normalizedContact, contact) as any
  if (!user) return res.status(401).json({ error: 'No account found for that contact' })
  return res.json({ token: signUser(user), user: { id: user.id, email: user.email, phone: user.phone, role: user.role, clientId: user.client_id, mustChangePassword: false } })
})

// Development Mode: passwordless role entry using dedicated dev accounts only. Never enabled when NODE_ENV=production.
const DEV_MODE_ENABLED = process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEV_LOGIN !== 'false'
const isLoopbackRequest = (req: express.Request) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')

app.get('/api/auth/dev-mode', (req, res) => res.json({ enabled: DEV_MODE_ENABLED && isLoopbackRequest(req) }))

app.post('/api/auth/dev-login', (req, res) => {
  if (!DEV_MODE_ENABLED || !isLoopbackRequest(req)) return res.status(404).json({ error: 'Not found' })
  const role = String(req.body.role ?? '').toLowerCase()
  if (!['client', 'trainer', 'owner'].includes(role)) return res.status(400).json({ error: 'Choose CLIENT, TRAINER or OWNER' })
  const email = `dev-${role}@dev.manufit.local`
  let user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email) as any
  if (!user) {
    const result = db.prepare('INSERT INTO users (email, password_hash, role, client_id, temp_password) VALUES (?, ?, ?, NULL, 0)')
      .run(email, bcrypt.hashSync(randomUUID(), 12), role)
    if (role === 'client') {
      db.prepare('UPDATE users SET client_id = id WHERE id = ?').run(result.lastInsertRowid)
      db.prepare('INSERT INTO profiles (client_id, name, goal, phone) VALUES (?, ?, ?, ?)').run(result.lastInsertRowid, 'Dev Client', 'Development access', '')
    }
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid)
  }
  return res.json({ token: signUser(user), user: { id: user.id, email: user.email, phone: user.phone, role: user.role, clientId: user.client_id, mustChangePassword: false } })
})

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => res.json({ user: req.user }))
app.patch('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const name = String(req.body.name ?? '').trim()
  const goal = String(req.body.goal ?? '').trim()
  const age = Number(req.body.age ?? 0)
  const gender = String(req.body.gender ?? '').trim()
  if (!req.user?.clientId) return res.status(400).json({ error: 'A client profile is required' })
  db.prepare('UPDATE profiles SET name = ?, goal = ?, age = ?, gender = ? WHERE client_id = ?').run(name, goal, Number.isFinite(age) && age > 0 ? age : null, gender, req.user.clientId)
  return res.json({ ok: true })
})
app.post('/api/auth/change-password', requireAuth, (req: AuthRequest, res) => {
  const password = String(req.body.password ?? '')
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' })
  db.prepare('UPDATE users SET password_hash = ?, temp_password = 0 WHERE id = ?').run(bcrypt.hashSync(password, 12), req.user!.id)
  return res.json({ ok: true })
})

app.get('/api/trainer/clients', requireAuth, requireTrainer, (_req, res) => res.json({ clients: db.prepare(`SELECT u.id, u.email, u.client_id as clientId, p.name, p.goal, u.temp_password as mustChangePassword, u.created_at as createdAt,
  (SELECT dc.habit_score FROM daily_checkins dc WHERE dc.client_id = u.id ORDER BY dc.date DESC, dc.id DESC LIMIT 1) as habitScore
  FROM users u LEFT JOIN profiles p ON p.client_id = u.id WHERE u.role = 'client' ORDER BY p.name, u.email`).all() }))
app.get('/api/trainer/dashboard', requireAuth, requireTrainer, (req: AuthRequest, res) => {
  const requestedDate = String(req.query.date ?? new Date().toISOString().slice(0, 10))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return res.status(400).json({ error: 'A valid date is required' })

  const totalClients = (db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'client'").get() as { count: number }).count
  const rows = db.prepare(`SELECT u.id as client_id, p.name, u.email, dc.portion, dc.sleep_hours, dc.workout_status, dc.stress_level, dc.date
    FROM users u
    LEFT JOIN profiles p ON p.client_id = u.id
    LEFT JOIN daily_checkins dc ON dc.client_id = u.id AND dc.date = ?
    WHERE u.role = 'client'
    ORDER BY p.name COLLATE NOCASE, u.email COLLATE NOCASE`).all(requestedDate)
  const checkedIn = (db.prepare(`SELECT COUNT(*) as count FROM daily_checkins dc
    INNER JOIN users u ON u.id = dc.client_id
    WHERE dc.date = ? AND u.role = 'client'`).get(requestedDate) as { count: number }).count
  const progressingWell = (db.prepare(`SELECT COUNT(*) as count FROM (
    SELECT dc.client_id FROM daily_checkins dc
    INNER JOIN users u ON u.id = dc.client_id
    WHERE u.role = 'client' AND dc.date >= date(?, '-6 days') AND dc.date <= ?
    GROUP BY dc.client_id
    HAVING COUNT(*) >= 3 AND AVG(CASE WHEN habit_score <= 1 THEN habit_score * 100 ELSE habit_score END) >= 70
  )`).get(requestedDate, requestedDate) as { count: number }).count

  return res.json({
    date: requestedDate,
    totalClients,
    checkedIn,
    notCheckedIn: Math.max(0, totalClients - checkedIn),
    progressingWell,
    checkins: rows,
  })
})
app.post('/api/trainer/clients', requireAuth, requireTrainer, (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase()
  const password = String(req.body.password ?? '')
  const name = String(req.body.name ?? '').trim()
  if (!email || password.length < 8 || !name) return res.status(400).json({ error: 'Name, email, and an 8+ character temporary password are required' })
  try {
    const result = db.transaction(() => {
      const user = db.prepare('INSERT INTO users (email, password_hash, role, temp_password) VALUES (?, ?, ?, 1)').run(email, bcrypt.hashSync(password, 12), 'client')
      db.prepare('UPDATE users SET client_id = id WHERE id = ?').run(user.lastInsertRowid)
      db.prepare('INSERT INTO profiles (client_id, name, goal) VALUES (?, ?, ?)').run(user.lastInsertRowid, name, String(req.body.goal ?? ''))
      return user.lastInsertRowid
    })()
    return res.status(201).json({ id: result })
  } catch { return res.status(409).json({ error: 'That email is already in use' }) }
})
app.post('/api/trainer/clients/:id/reset-password', requireAuth, requireTrainer, (req, res) => {
  const password = String(req.body.password ?? '')
  if (password.length < 8) return res.status(400).json({ error: 'Temporary password must be at least 8 characters' })
  db.prepare('UPDATE users SET password_hash = ?, temp_password = 1 WHERE id = ? AND role = ?').run(bcrypt.hashSync(password, 12), Number(req.params.id), 'client')
  return res.json({ ok: true })
})

app.get('/api/dashboard', requireAuth, (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.query.clientId as string | undefined)
  if (!clientId) return res.status(400).json({ error: 'A client room is required' })
  const profile = db.prepare('SELECT * FROM profiles WHERE client_id = ?').get(clientId)
  const daily = db.prepare('SELECT * FROM daily_tracking WHERE client_id = ? ORDER BY date DESC').all(clientId)
  const monthly = db.prepare('SELECT * FROM monthly_tracking WHERE client_id = ? ORDER BY date DESC').all(clientId).map((record: any) => ({ ...record, photos: JSON.parse(record.photos) }))
  const slots = db.prepare('SELECT * FROM slots WHERE client_id = ? ORDER BY starts_at').all(clientId)
  const reports = db.prepare('SELECT * FROM progress_reports WHERE client_id = ? ORDER BY created_at DESC').all(clientId)
  return res.json({ profile, daily, monthly, slots, reports })
})

app.put('/api/daily/:date', requireAuth, (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.body.clientId)
  if (!clientId) return res.status(400).json({ error: 'Client room is required' })
  const energy = req.body.energy
  if (!validEnergy(energy)) {
    return res.status(400).json({ error: 'Energy must be an integer from 1 to 5' })
  }
  const submittedBy = req.user?.email ?? 'Client'
  saveDailyTracking(db, clientId, req.params.date, {
    food: String(req.body.food), sleep: String(req.body.sleep), stress: String(req.body.stress),
    training: String(req.body.training), submittedBy, energy,
  })
  return res.json({ ok: true })
})

app.put('/api/monthly/:date', requireAuth, (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.body.clientId)
  if (!clientId) return res.status(400).json({ error: 'Client room is required' })
  const record = req.body
  const measurements = [record.weight, record.waist, record.chest ?? null, record.hips ?? null, record.arms ?? null, record.thighs ?? null, record.calf ?? null, record.neck ?? null]
  if (!validProgressDate(req.params.date) || !validMeasurement(record.weight) || !validMeasurement(record.waist)
    || !measurements.slice(2).every((value) => validMeasurement(value, true))
    || !['kg', 'lb'].includes(record.weightUnit) || !['cm', 'in'].includes(record.waistUnit)) {
    return res.status(400).json({ error: 'Enter a valid date, measurement values, and supported units' })
  }
  saveMonthlyProgress(db, clientId, req.params.date, {
    weight: record.weight, weightUnit: record.weightUnit, waist: record.waist, waistUnit: record.waistUnit,
    chest: record.chest ?? null, hips: record.hips ?? null, arms: record.arms ?? null,
    thighs: record.thighs ?? null, calf: record.calf ?? null, neck: record.neck ?? null,
  })
  return res.json({ ok: true })
})

app.get('/api/monthly/photos', requireAuth, (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.query.clientId as string | undefined)
  if (!clientId) return res.status(400).json({ error: 'Client room is required' })
  const photos = db.prepare(`SELECT date, view_type AS viewType, MAX(id) AS latestId
    FROM progress_photos WHERE client_id = ? GROUP BY date, view_type`).all(clientId)
  return res.json(photos)
})

const progressPhotoBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' })

app.get('/api/monthly/:date/photos/:view', requireAuth, async (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.query.clientId as string | undefined)
  if (!clientId) return res.status(400).json({ error: 'Client room is required' })
  if (!validProgressDate(req.params.date) || !['front', 'side', 'back'].includes(req.params.view)) {
    return res.status(400).json({ error: 'Invalid progress photo request' })
  }
  const photo = db.prepare('SELECT storage_path FROM progress_photos WHERE client_id = ? AND date = ? AND LOWER(view_type) = ? ORDER BY id DESC LIMIT 1')
    .get(clientId, req.params.date, req.params.view) as { storage_path: string } | undefined
  if (!photo || path.basename(photo.storage_path) !== photo.storage_path) return res.status(404).json({ error: 'Progress photo not found' })
  const photoPath = path.join(privateProgressPhotoDirectory, photo.storage_path)
  try {
    const image = await readFile(photoPath)
    const extension = path.extname(photo.storage_path).toLowerCase()
    const contentType = extension === '.jpg' ? 'image/jpeg' : extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : null
    if (!contentType) return res.status(404).json({ error: 'Progress photo not found' })
    res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
    return res.send(image)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(404).json({ error: 'Progress photo file not found' })
    console.error('Unable to read private progress photo', error)
    return res.status(500).json({ error: 'Unable to load progress photo' })
  }
})

app.put('/api/monthly/:date/photos/:view', requireAuth, (req: AuthRequest, res) => {
  const clientId = scopedClientId(req, req.query.clientId as string | undefined)
  if (!clientId) return res.status(400).json({ error: 'Client room is required' })
  if (!validProgressDate(req.params.date) || !['front', 'side', 'back'].includes(req.params.view)) {
    return res.status(400).json({ error: 'Invalid progress photo request' })
  }
  if (!db.prepare('SELECT 1 FROM monthly_tracking WHERE client_id = ? AND date = ?').get(clientId, req.params.date)) {
    return res.status(409).json({ error: 'Save the monthly measurements before uploading photos' })
  }
  progressPhotoBody(req, res, async (parseError) => {
    if (parseError) return res.status(parseError.status === 413 ? 413 : 400).json({ error: parseError.message })
    if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'Upload a JPEG, PNG, or WebP image' })
    const contentType = String(req.headers['content-type'] ?? '').split(';')[0].toLowerCase()
    const extension = progressPhotoExtension(contentType, req.body)
    if (!extension) return res.status(415).json({ error: 'The photo format is not supported or the file is invalid' })
    const filename = `${randomUUID()}.${extension}`
    const photoPath = path.join(privateProgressPhotoDirectory, filename)
    try {
      await mkdir(privateProgressPhotoDirectory, { recursive: true })
      await writeFile(photoPath, req.body, { flag: 'wx' })
      try {
        db.prepare('INSERT INTO progress_photos (client_id, date, view_type, storage_path, source) VALUES (?, ?, ?, ?, ?)')
          .run(clientId, req.params.date, req.params.view, filename, 'monthly-progress')
      } catch (error) {
        console.error('Unable to save private progress photo metadata', error)
        try {
          await unlink(photoPath)
        } catch (cleanupError) {
          console.error('Unable to clean up an unreferenced progress photo', cleanupError)
        }
        return res.status(500).json({ error: 'Unable to save progress photo' })
      }
      return res.status(201).json({ ok: true, viewType: req.params.view })
    } catch (error) {
      console.error('Unable to store private progress photo', error)
      return res.status(500).json({ error: 'Unable to save progress photo' })
    }
  })
})

app.listen(PORT, () => console.log(`ManuFit API listening on http://localhost:${PORT}`))
