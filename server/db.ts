import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'instance', 'digitalwell.db');

export interface DbUser {
  id: number;
  full_name: string;
  email: string;
  college_name: string;
  city: string;
  state: string;
  phone_whatsapp: string;
  preferred_channel: 'email' | 'whatsapp' | 'both';
  alerts_consent: number;
  auto_send_reports: number;
  usage_monitoring_consent: number;
  usage_consent_updated_at: string | null;
  usage_sync_scope: 'totals_only' | 'apps_and_categories';
  sync_token_hash: string | null;
  role: 'admin' | 'student';
  plan_tier: 'free' | 'premium' | 'gold';
  plan_code: 'free' | 'premium_1m' | 'premium_3m' | 'gold_1y';
  plan_expires_at: string | null;
  mentor_name: string;
  mentor_email: string;
  mentor_whatsapp: string;
  parent_auto_alerts: number;
  parent_notify_mode: 'alerts_only' | 'daily_and_alerts';
  social_limit: number;
  gaming_limit: number;
  entertainment_limit: number;
  betting_limit: number;
  password_hash: string;
  daily_goal: number;
  theme_preference: 'light' | 'dark';
  last_login_at: string | null;
  created_at: string;
}

export interface SafeUser {
  id: number;
  full_name: string;
  email: string;
  college_name: string;
  city: string;
  state: string;
  phone_whatsapp: string;
  preferred_channel: 'email' | 'whatsapp' | 'both';
  alerts_consent: boolean;
  auto_send_reports: boolean;
  usage_monitoring_consent: boolean;
  usage_consent_updated_at: string | null;
  usage_sync_scope: 'totals_only' | 'apps_and_categories';
  has_sync_key: boolean;
  role: 'admin' | 'student';
  plan_tier: 'free' | 'premium' | 'gold';
  plan_code: 'free' | 'premium_1m' | 'premium_3m' | 'gold_1y';
  plan_expires_at: string | null;
  effective_plan_tier: 'free' | 'premium' | 'gold';
  mentor_name: string;
  mentor_email: string;
  mentor_whatsapp: string;
  parent_auto_alerts: boolean;
  parent_notify_mode: 'alerts_only' | 'daily_and_alerts';
  social_limit: number;
  gaming_limit: number;
  entertainment_limit: number;
  betting_limit: number;
  daily_goal: number;
  theme_preference: 'light' | 'dark';
  last_login_at: string | null;
  created_at: string;
}

export function getAdminEmail(): string {
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return configured || 'hussain60722@gmail.com';
}

export function resolveEffectivePlanTier(
  role: string,
  planTier: string,
  planExpiresAt: string | null
): 'free' | 'premium' | 'gold' {
  if (role === 'admin') return 'gold';
  if (planTier !== 'premium' && planTier !== 'gold') return 'free';
  if (planExpiresAt) {
    const exp = new Date(planExpiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return 'free';
    }
  }
  return planTier;
}

export function toSafeUser(user: DbUser): SafeUser {
  const planTier = user.plan_tier === 'gold' || user.plan_tier === 'premium' ? user.plan_tier : 'free';
  const planCode =
    user.plan_code === 'gold_1y' || user.plan_code === 'premium_3m' || user.plan_code === 'premium_1m'
      ? user.plan_code
      : 'free';
  const role = user.role === 'admin' ? 'admin' : 'student';
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    college_name: user.college_name,
    city: user.city || '',
    state: user.state || '',
    phone_whatsapp: user.phone_whatsapp || '',
    preferred_channel:
      user.preferred_channel === 'whatsapp' || user.preferred_channel === 'both'
        ? user.preferred_channel
        : 'email',
    alerts_consent: Boolean(user.alerts_consent),
    auto_send_reports: user.auto_send_reports === undefined ? true : Boolean(user.auto_send_reports),
    usage_monitoring_consent: Boolean(user.usage_monitoring_consent),
    usage_consent_updated_at: user.usage_consent_updated_at || null,
    usage_sync_scope: user.usage_sync_scope === 'totals_only' ? 'totals_only' : 'apps_and_categories',
    has_sync_key: Boolean(user.sync_token_hash),
    role,
    plan_tier: planTier,
    plan_code: planCode,
    plan_expires_at: user.plan_expires_at || null,
    effective_plan_tier: resolveEffectivePlanTier(role, planTier, user.plan_expires_at || null),
    mentor_name: user.mentor_name || '',
    mentor_email: user.mentor_email || '',
    mentor_whatsapp: user.mentor_whatsapp || '',
    parent_auto_alerts: Boolean(user.parent_auto_alerts),
    parent_notify_mode: user.parent_notify_mode === 'daily_and_alerts' ? 'daily_and_alerts' : 'alerts_only',
    social_limit: typeof user.social_limit === 'number' ? user.social_limit : 2.0,
    gaming_limit: typeof user.gaming_limit === 'number' ? user.gaming_limit : 1.5,
    entertainment_limit: typeof user.entertainment_limit === 'number' ? user.entertainment_limit : 1.5,
    betting_limit: typeof user.betting_limit === 'number' ? user.betting_limit : 0.0,
    daily_goal: user.daily_goal,
    theme_preference: user.theme_preference === 'dark' ? 'dark' : 'light',
    last_login_at: user.last_login_at || null,
    created_at: user.created_at,
  };
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

let instance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (instance) {
    return instance;
  }

  const configuredPath = process.env.SQLITE_DB_PATH?.trim();
  const dbPath = configuredPath ? path.resolve(configuredPath) : DEFAULT_DB_PATH;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      college_name TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      phone_whatsapp TEXT NOT NULL DEFAULT '',
      preferred_channel TEXT NOT NULL DEFAULT 'email',
      alerts_consent INTEGER NOT NULL DEFAULT 1,
      auto_send_reports INTEGER NOT NULL DEFAULT 1,
      usage_monitoring_consent INTEGER NOT NULL DEFAULT 0,
      usage_consent_updated_at TEXT,
      usage_sync_scope TEXT NOT NULL DEFAULT 'apps_and_categories',
      sync_token_hash TEXT,
      role TEXT NOT NULL DEFAULT 'student',
      plan_tier TEXT NOT NULL DEFAULT 'free',
      plan_code TEXT NOT NULL DEFAULT 'free',
      plan_expires_at TEXT,
      mentor_name TEXT NOT NULL DEFAULT '',
      mentor_email TEXT NOT NULL DEFAULT '',
      mentor_whatsapp TEXT NOT NULL DEFAULT '',
      parent_auto_alerts INTEGER NOT NULL DEFAULT 0,
      parent_notify_mode TEXT NOT NULL DEFAULT 'alerts_only',
      social_limit REAL NOT NULL DEFAULT 2.0,
      gaming_limit REAL NOT NULL DEFAULT 1.5,
      entertainment_limit REAL NOT NULL DEFAULT 1.5,
      betting_limit REAL NOT NULL DEFAULT 0.0,
      password_hash TEXT NOT NULL,
      daily_goal REAL NOT NULL DEFAULT 4.0 CHECK (daily_goal >= 0.5 AND daily_goal <= 18.0),
      theme_preference TEXT NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark')),
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS usage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      usage_date TEXT NOT NULL,
      social_media REAL NOT NULL DEFAULT 0 CHECK (social_media >= 0 AND social_media <= 24),
      gaming REAL NOT NULL DEFAULT 0 CHECK (gaming >= 0 AND gaming <= 24),
      betting_apps REAL NOT NULL DEFAULT 0 CHECK (betting_apps >= 0 AND betting_apps <= 24),
      education REAL NOT NULL DEFAULT 0 CHECK (education >= 0 AND education <= 24),
      entertainment REAL NOT NULL DEFAULT 0 CHECK (entertainment >= 0 AND entertainment <= 24),
      communication REAL NOT NULL DEFAULT 0 CHECK (communication >= 0 AND communication <= 24),
      other REAL NOT NULL DEFAULT 0 CHECK (other >= 0 AND other <= 24),
      total_hours REAL NOT NULL DEFAULT 0 CHECK (total_hours >= 0 AND total_hours <= 24),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      UNIQUE (user_id, usage_date)
    );

    CREATE TABLE IF NOT EXISTS app_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      usage_record_id INTEGER NOT NULL,
      usage_date TEXT NOT NULL,
      app_name TEXT NOT NULL,
      category TEXT NOT NULL,
      hours REAL NOT NULL DEFAULT 0 CHECK (hours >= 0 AND hours <= 24),
      is_betting_app INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      FOREIGN KEY (usage_record_id) REFERENCES usage_records (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      college_name TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL DEFAULT 'login',
      device_type TEXT NOT NULL DEFAULT 'Unknown',
      browser_os TEXT NOT NULL DEFAULT '',
      source_link TEXT NOT NULL DEFAULT 'Direct',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      usage_date TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'warning',
      category TEXT NOT NULL DEFAULT 'betting_risk',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      betting_hours REAL NOT NULL DEFAULT 0,
      total_hours REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      sent_by_user_id INTEGER,
      channel TEXT NOT NULL,
      kind TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      message_body TEXT NOT NULL,
      delivery_mode TEXT NOT NULL DEFAULT 'manual_link',
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_ref TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      plan_code TEXT NOT NULL,
      plan_tier TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      duration_days INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'upi',
      utr_reference TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by_user_id INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Focused Study',
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5 AND duration_minutes <= 180),
      completed_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_usage_user_date
      ON usage_records (user_id, usage_date DESC);

    CREATE INDEX IF NOT EXISTS idx_app_logs_record
      ON app_usage_logs (usage_record_id);

    CREATE INDEX IF NOT EXISTS idx_app_logs_user_date
      ON app_usage_logs (user_id, usage_date DESC);

    CREATE INDEX IF NOT EXISTS idx_login_logs_created
      ON login_logs (created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_alerts_created
      ON alerts (created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_notifications_created
      ON notification_logs (created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_orders_user
      ON payment_orders (user_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_orders_status
      ON payment_orders (status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_focus_user_date
      ON focus_sessions (user_id, completed_date DESC);

    CREATE INDEX IF NOT EXISTS idx_sessions_user
      ON sessions (user_id);

    CREATE INDEX IF NOT EXISTS idx_sessions_expires
      ON sessions (expires_at);
  `);

  // Safe idempotent migrations for any existing database file
  ensureColumn(db, 'users', 'city', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'state', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'phone_whatsapp', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'preferred_channel', "TEXT NOT NULL DEFAULT 'email'");
  ensureColumn(db, 'users', 'alerts_consent', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'users', 'auto_send_reports', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'users', 'usage_monitoring_consent', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'users', 'usage_consent_updated_at', 'TEXT');
  ensureColumn(db, 'users', 'usage_sync_scope', "TEXT NOT NULL DEFAULT 'apps_and_categories'");
  ensureColumn(db, 'users', 'sync_token_hash', 'TEXT');
  ensureColumn(db, 'users', 'role', "TEXT NOT NULL DEFAULT 'student'");
  ensureColumn(db, 'users', 'plan_tier', "TEXT NOT NULL DEFAULT 'free'");
  ensureColumn(db, 'users', 'plan_code', "TEXT NOT NULL DEFAULT 'free'");
  ensureColumn(db, 'users', 'plan_expires_at', 'TEXT');
  ensureColumn(db, 'users', 'mentor_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'mentor_email', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'mentor_whatsapp', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'parent_auto_alerts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'users', 'parent_notify_mode', "TEXT NOT NULL DEFAULT 'alerts_only'");
  ensureColumn(db, 'users', 'social_limit', 'REAL NOT NULL DEFAULT 2.0');
  ensureColumn(db, 'users', 'gaming_limit', 'REAL NOT NULL DEFAULT 1.5');
  ensureColumn(db, 'users', 'entertainment_limit', 'REAL NOT NULL DEFAULT 1.5');
  ensureColumn(db, 'users', 'betting_limit', 'REAL NOT NULL DEFAULT 0.0');
  ensureColumn(db, 'users', 'last_login_at', 'TEXT');
  ensureColumn(db, 'usage_records', 'betting_apps', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'login_logs', 'device_type', "TEXT NOT NULL DEFAULT 'Unknown'");
  ensureColumn(db, 'login_logs', 'browser_os', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'login_logs', 'source_link', "TEXT NOT NULL DEFAULT 'Direct'");

  // Seed default automation settings if not present
  const defaultSettings: Array<[string, string]> = [
    ['upi_id', process.env.UPI_ID?.trim() || ''],
    ['merchant_name', 'HA DigitalWell'],
    ['auto_dispatch_on_log', '1'],
    ['auto_dispatch_alerts', '1'],
  ];
  const seedSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of defaultSettings) {
    seedSetting.run(k, v);
  }

  // Ensure strictly the configured creator email carries admin role; demote any other account
  db.prepare("UPDATE users SET role = 'admin' WHERE lower(email) = lower(?)").run(getAdminEmail());
  db.prepare("UPDATE users SET role = 'student' WHERE lower(email) != lower(?)").run(getAdminEmail());

  // Prune expired sessions on boot
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

  instance = db;
  return db;
}

export function getAppSetting(db: DatabaseSync, key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setAppSetting(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
}
