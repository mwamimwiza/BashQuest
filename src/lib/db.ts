import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.BASHQUEST_DATA_DIR || path.join(process.cwd(), "data");
export const DB_FILE = path.join(DATA_DIR, "bashquest.db");
export const BACKUP_DIR = path.join(DATA_DIR, "backups");
const MAX_BACKUPS = 10;
const BACKUP_RE = /^[a-zA-Z0-9._-]+\.db$/;

type GlobalWithDb = typeof globalThis & {
  __bashquestDb?: Database.Database;
  __bashquestBackupDay?: string;
};

function ensureColumn(db: Database.Database, table: string, column: string, ddl: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

function pruneBackups(): void {
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => BACKUP_RE.test(f))
      .sort();
    while (files.length > MAX_BACKUPS) {
      const old = files.shift()!;
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, old));
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

function ensureDailyBackup(db: Database.Database, g: GlobalWithDb): void {
  const day = new Date().toISOString().slice(0, 10);
  if (g.__bashquestBackupDay === day) return;
  g.__bashquestBackupDay = day;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const dest = path.join(BACKUP_DIR, `bashquest-daily-${day}.db`);
    if (!fs.existsSync(dest)) {
      db.pragma("wal_checkpoint(TRUNCATE)");
      fs.copyFileSync(DB_FILE, dest);
      pruneBackups();
    }
  } catch {
    /* backups must never stop the app */
  }
}

/** Old databases had user_id as the primary key of class_members (one class per student). */
function migrateClassMembers(db: Database.Database): void {
  const cols = db.prepare("PRAGMA table_info(class_members)").all() as {
    name: string;
    pk: number;
  }[];
  if (cols.length === 0) return;
  if (cols.some((c) => c.name === "id")) return;
  db.exec(`
    ALTER TABLE class_members RENAME TO class_members_old;
    CREATE TABLE class_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL,
      UNIQUE(user_id, class_id)
    );
    INSERT OR IGNORE INTO class_members (user_id, class_id, joined_at)
      SELECT user_id, class_id, joined_at FROM class_members_old;
    DROP TABLE class_members_old;
  `);
}

export function getDb(): Database.Database {
  const g = globalThis as GlobalWithDb;
  if (g.__bashquestDb) return g.__bashquestDb;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_FILE);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS progress (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      completed TEXT NOT NULL DEFAULT '[]',
      active_quest TEXT,
      challenges TEXT NOT NULL DEFAULT '[]',
      active_challenge TEXT,
      streak INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      last_day TEXT NOT NULL DEFAULT '',
      last_active INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      chapters TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS class_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL,
      UNIQUE(user_id, class_id)
    );

    CREATE TABLE IF NOT EXISTS class_teachers (
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (class_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS reset_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      note TEXT NOT NULL DEFAULT '',
      temp_password TEXT,
      created_at INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'info',
      text TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      due_at INTEGER NOT NULL,
      quests TEXT NOT NULL DEFAULT '[]',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assignment_done (
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      done_at INTEGER NOT NULL,
      PRIMARY KEY (assignment_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS quest_notes (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      quest_id TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, quest_id)
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      quest_id TEXT NOT NULL DEFAULT 'general',
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_quests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      brief TEXT NOT NULL,
      hint TEXT NOT NULL DEFAULT '',
      xp INTEGER NOT NULL DEFAULT 25,
      check_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sandboxes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      snapshot TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);

  migrateClassMembers(db);

  ensureColumn(db, "users", "role", "role TEXT NOT NULL DEFAULT 'student'");
  ensureColumn(db, "users", "password_hash", "password_hash TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "active_class_id", "active_class_id INTEGER");
  ensureColumn(db, "progress", "challenges", "challenges TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "progress", "active_challenge", "active_challenge TEXT");
  ensureColumn(db, "progress", "streak", "streak INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "progress", "best_streak", "best_streak INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "progress", "last_day", "last_day TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "progress", "last_active", "last_active INTEGER NOT NULL DEFAULT 0");

  // First run: create the admin account from env values (or safe defaults).
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!admin) {
    const email = (process.env.BASHQUEST_ADMIN_EMAIL || "admin@bashquest.local")
      .trim()
      .toLowerCase();
    const password = process.env.BASHQUEST_ADMIN_PASSWORD || "bashquest";
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as
      | { id: number }
      | undefined;
    if (existing) {
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
    } else {
      db.prepare(
        "INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
      ).run(email, "Admin", bcrypt.hashSync(password, 10), Date.now());
    }
  }

  ensureDailyBackup(db, g);
  g.__bashquestDb = db;
  return db;
}

export function addNotification(userId: number, kind: string, text: string): void {
  try {
    getDb()
      .prepare("INSERT INTO notifications (user_id, kind, text, created_at) VALUES (?, ?, ?, ?)")
      .run(userId, kind, text, Date.now());
  } catch {
    /* ignore */
  }
}

export function listBackups(): { file: string; size: number; time: number }[] {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    return fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => BACKUP_RE.test(f))
      .map((file) => {
        const st = fs.statSync(path.join(BACKUP_DIR, file));
        return { file, size: st.size, time: st.mtimeMs };
      })
      .sort((a, b) => b.file.localeCompare(a.file));
  } catch {
    return [];
  }
}

export function createBackupNow(): string | null {
  const g = globalThis as GlobalWithDb;
  try {
    const db = getDb();
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    db.pragma("wal_checkpoint(TRUNCATE)");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const name = `bashquest-backup-${stamp}.db`;
    fs.copyFileSync(DB_FILE, path.join(BACKUP_DIR, name));
    pruneBackups();
    g.__bashquestBackupDay = new Date().toISOString().slice(0, 10);
    return name;
  } catch {
    return null;
  }
}

export function restoreBackup(file: string): boolean {
  if (!BACKUP_RE.test(file)) return false;
  const src = path.join(BACKUP_DIR, file);
  if (!fs.existsSync(src)) return false;
  const g = globalThis as GlobalWithDb;
  try {
    if (g.__bashquestDb) {
      try {
        g.__bashquestDb.pragma("wal_checkpoint(TRUNCATE)");
      } catch {
        /* ignore */
      }
      g.__bashquestDb.close();
    }
    g.__bashquestDb = undefined;
    g.__bashquestBackupDay = undefined;
    fs.copyFileSync(src, DB_FILE);
    for (const suffix of ["-wal", "-shm"]) {
      try {
        fs.unlinkSync(DB_FILE + suffix);
      } catch {
        /* ignore */
      }
    }
    return true;
  } catch {
    return false;
  }
}
