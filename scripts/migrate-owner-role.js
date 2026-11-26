const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const root = path.resolve(__dirname, '..');
const dbPath = path.join(root, 'server', 'manufit.db');
const backupPath = path.join(root, 'server', 'manufit.db.backup');

if (!fs.existsSync(dbPath)) {
  throw new Error('DB_NOT_FOUND');
}

fs.copyFileSync(dbPath, backupPath);
const db = new Database(dbPath);

const schemaRow = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
const schemaSql = schemaRow ? schemaRow.sql : '';
const beforeRoles = db.prepare("SELECT role, COUNT(*) AS c FROM users GROUP BY role ORDER BY role").all();
const beforeUsers = db.prepare('SELECT id, email, phone, role, client_id, temp_password, created_at FROM users ORDER BY id').all();

console.log('BACKUP_CREATED=' + fs.existsSync(backupPath));
console.log('BACKUP_PATH=' + backupPath);
console.log('SCHEMA_BEFORE=' + schemaSql);
console.log('ROLES_BEFORE=' + JSON.stringify(beforeRoles));
console.log('USER_COUNT_BEFORE=' + beforeUsers.length);

const targetConstraint = "CHECK(role IN ('owner', 'trainer', 'client'))";
if (!schemaSql.includes(targetConstraint)) {
  db.pragma('foreign_keys = OFF');

  db.exec('ALTER TABLE users RENAME TO users_old');
  db.exec(`CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT COLLATE NOCASE,
    phone TEXT,
    password_hash TEXT,
    role TEXT NOT NULL CHECK(role IN ('owner', 'trainer', 'client')),
    client_id INTEGER,
    temp_password INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  db.exec(`INSERT INTO users (id, email, phone, password_hash, role, client_id, temp_password, created_at)
    SELECT id, email, phone, password_hash, role, client_id, temp_password, created_at
    FROM users_old`);

  db.exec('DROP TABLE users_old');
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL AND email <> ''");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique ON users(phone) WHERE phone IS NOT NULL AND phone <> ''");

  db.pragma('foreign_keys = ON');
  console.log('MIGRATION=APPLIED');
} else {
  console.log('MIGRATION=SKIPPED');
}

const schemaAfter = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
const afterRoles = db.prepare("SELECT role, COUNT(*) AS c FROM users GROUP BY role ORDER BY role").all();
const afterUsers = db.prepare('SELECT id, email, phone, role, client_id, temp_password, created_at FROM users ORDER BY id').all();

const acceptOwner = db.prepare("INSERT INTO users (email, password_hash, role, client_id) VALUES (?, ?, ?, NULL)").run('owner.check@manufit.local', 'owner-check-token', 'owner');
const ownerInsertedId = Number(acceptOwner.lastInsertRowid);
const ownerExists = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'owner' AND email = ?").get('owner.check@manufit.local').c;

db.prepare('DELETE FROM users WHERE id = ?').run(ownerInsertedId);

console.log('SCHEMA_AFTER=' + (schemaAfter ? schemaAfter.sql : 'NONE'));
console.log('ROLES_AFTER=' + JSON.stringify(afterRoles));
console.log('USER_COUNT_AFTER=' + afterUsers.length);
console.log('USER_ROWS_AFTER=' + JSON.stringify(afterUsers));
console.log('OWNER_ROLE_ACCEPTED=' + (ownerExists === 1 ? 'true' : 'false'));
console.log('DATA_PRESERVED=' + (JSON.stringify(beforeUsers) === JSON.stringify(afterUsers) ? 'true' : 'false'));

db.close();
