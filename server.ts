import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import {
  getAdminEmail,
  getAppSetting,
  getDb,
  setAppSetting,
  toSafeUser,
  type DbUser,
  type SafeUser,
} from './server/db.ts';
import {
  PLAN_CATALOG,
  PLAN_LIST,
  computeExpiryIso,
  hasTierAccess,
  isPaidPlanCode,
  isValidPlanCode,
} from './server/plans.ts';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  dispatchViaConfiguredProvider,
  formatReportMessage,
  getDispatchCapabilities,
  sanitizePhoneDigits,
} from './server/notifications.ts';
import {
  buildAnalyticsPayload,
  computeWellbeingScore,
  generateRecommendations,
  getTodayIso,
  isKnownBettingAppName,
  shiftIsoDate,
  type AppUsageLog,
  type UsageRecord,
} from './server/wellbeing.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const SESSION_COOKIE_NAME = 'ha_dw_session';
const SHORT_SESSION_MS = 24 * 60 * 60 * 1000;
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

const _sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
void _sessionSecret;

const db = getDb();

interface AuthedRequest extends Request {
  user?: SafeUser;
  csrfToken?: string;
  sessionTokenHash?: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return req.secure;
}

function setSessionCookie(res: Response, req: Request, token: string, rememberMe: boolean): void {
  const secure = isSecureRequest(req);
  const parts = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly'];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  if (rememberMe) {
    parts.push(`Max-Age=${Math.floor(REMEMBER_SESSION_MS / 1000)}`);
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, req: Request): void {
  const secure = isSecureRequest(req);
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function createSession(res: Response, req: Request, userId: number, rememberMe: boolean): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + (rememberMe ? REMEMBER_SESSION_MS : SHORT_SESSION_MS);

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, csrf_token, remember_me, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(tokenHash, userId, csrfToken, rememberMe ? 1 : 0, expiresAt);

  setSessionCookie(res, req, token, rememberMe);
  return csrfToken;
}

function getSessionFromRequest(req: Request): {
  user: SafeUser;
  csrfToken: string;
  tokenHash: string;
} | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 16) return null;

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.csrf_token, s.expires_at,
              u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (DbUser & { token_hash: string; csrf_token: string; expires_at: number }) | undefined;

  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    user: toSafeUser(row),
    csrfToken: row.csrf_token,
    tokenHash: row.token_hash,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  req.user = session.user;
  req.csrfToken = session.csrfToken;
  req.sessionTokenHash = session.tokenHash;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin' || req.user.email.toLowerCase() !== getAdminEmail()) {
    res.status(404).json({ error: 'API endpoint not found.' });
    return;
  }
  next();
}

function checkSameOriginOrHeader(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'HA-DigitalWell') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
  const host = forwardedHost || req.headers.host;
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

function requireCsrf(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!checkSameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Request origin validation failed.' });
    return;
  }
  const headerToken = req.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || !req.csrfToken) {
    res.status(403).json({ error: 'Missing CSRF security token. Please refresh and try again.' });
    return;
  }
  const a = Buffer.from(headerToken);
  const b = Buffer.from(req.csrfToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(403).json({ error: 'Invalid CSRF security token. Please refresh and try again.' });
    return;
  }
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function validatePasswordStrength(password: string): string | null {
  if (password.length === 0) return 'Please enter a password.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  return null;
}

function validateOptionalPhone(raw: unknown): { value: string } | { error: string } {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return { value: '' };
  const digits = sanitizePhoneDigits(str);
  if (digits.length < 10 || digits.length > 15) {
    return { error: 'Please enter a valid 10–15 digit WhatsApp/phone number.' };
  }
  return { value: digits };
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseHoursField(raw: unknown, label: string): { value: number } | { error: string } {
  const num = Number(raw);
  if (!Number.isFinite(num)) return { error: `${label} must be a valid number.` };
  if (num < 0) return { error: `${label} cannot be negative.` };
  if (num > 24) return { error: `${label} cannot exceed 24 hours.` };
  return { value: Math.round(num * 100) / 100 };
}

interface ParsedAppLogInput {
  app_name: string;
  category: string;
  hours: number;
  is_betting_app: boolean;
}

function validateUsageBody(body: Record<string, unknown>) {
  const usageDate = typeof body.usage_date === 'string' ? body.usage_date.trim() : '';
  if (!isValidIsoDate(usageDate)) {
    return { error: 'Please select a valid date (YYYY-MM-DD).' };
  }
  if (usageDate > getTodayIso()) {
    return { error: 'Future dates cannot be logged yet.' };
  }

  const fields = [
    ['social_media', 'Social media hours'],
    ['gaming', 'Gaming hours'],
    ['betting_apps', 'Betting / real-money app hours'],
    ['education', 'Education hours'],
    ['entertainment', 'Entertainment hours'],
    ['communication', 'Communication hours'],
    ['other', 'Other usage hours'],
  ] as const;

  const parsed: Record<string, number> = {};
  for (const [key, label] of fields) {
    const res = parseHoursField(body[key] ?? 0, label);
    if ('error' in res) return { error: res.error };
    parsed[key] = res.value;
  }

  const allowedCategories = new Set([
    'education',
    'social_media',
    'gaming',
    'betting_apps',
    'entertainment',
    'communication',
    'other',
  ]);
  const appLogs: ParsedAppLogInput[] = [];
  if (Array.isArray(body.app_logs)) {
    for (const item of body.app_logs.slice(0, 25)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const appName = typeof obj.app_name === 'string' ? obj.app_name.trim().slice(0, 60) : '';
      if (!appName) continue;
      const hrRes = parseHoursField(obj.hours ?? 0, `${appName} hours`);
      if ('error' in hrRes) return { error: hrRes.error };
      if (hrRes.value <= 0) continue;
      const rawCat = typeof obj.category === 'string' ? obj.category.trim() : 'other';
      const autoBet = isKnownBettingAppName(appName);
      const category = autoBet
        ? 'betting_apps'
        : allowedCategories.has(rawCat)
        ? rawCat
        : 'other';
      appLogs.push({
        app_name: appName,
        category,
        hours: hrRes.value,
        is_betting_app: autoBet || category === 'betting_apps' || Boolean(obj.is_betting_app),
      });
    }
  }

  const total =
    Math.round(
      (parsed.social_media +
        parsed.gaming +
        parsed.betting_apps +
        parsed.education +
        parsed.entertainment +
        parsed.communication +
        parsed.other) *
        100
    ) / 100;

  if (total > 24) {
    return { error: `Total screen time (${total.toFixed(1)}h) cannot exceed 24 hours in a single day.` };
  }

  return {
    data: {
      usage_date: usageDate,
      social_media: parsed.social_media,
      gaming: parsed.gaming,
      betting_apps: parsed.betting_apps,
      education: parsed.education,
      entertainment: parsed.entertainment,
      communication: parsed.communication,
      other: parsed.other,
      total_hours: total,
      appLogs,
    },
  };
}

function parseDeviceInfo(req: Request, rawSource?: unknown): {
  deviceType: string;
  browserOs: string;
  sourceLink: string;
} {
  const ua = String(req.headers['user-agent'] || '');
  const isTablet = /ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua);
  const isMobile = !isTablet && /mobile|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(ua);
  const deviceType = isTablet ? 'Tablet' : isMobile ? 'Mobile Phone' : ua ? 'Laptop / Desktop' : 'Unknown';

  const browser =
    /whatsapp/i.test(ua) ? 'WhatsApp App' :
    /instagram/i.test(ua) ? 'Instagram App' :
    /fbav|fban/i.test(ua) ? 'Facebook App' :
    /edg\//i.test(ua) ? 'Edge' :
    /opr\/|opera/i.test(ua) ? 'Opera' :
    /chrome|crios/i.test(ua) ? 'Chrome' :
    /firefox|fxios/i.test(ua) ? 'Firefox' :
    /safari/i.test(ua) ? 'Safari' :
    'Browser';

  const os =
    /android/i.test(ua) ? 'Android' :
    /iphone|ipad|ipod/i.test(ua) ? 'iOS' :
    /windows/i.test(ua) ? 'Windows' :
    /mac os x|macintosh/i.test(ua) ? 'macOS' :
    /cros/i.test(ua) ? 'ChromeOS' :
    /linux/i.test(ua) ? 'Linux' :
    '';

  const browserOs = os ? `${browser} · ${os}` : browser;

  let sourceLink = '';
  if (typeof rawSource === 'string') {
    sourceLink = rawSource.trim().slice(0, 60).replace(/[^a-zA-Z0-9._\-\s()]/g, '');
  }
  if (!sourceLink) {
    const referer = String(req.headers.referer || '');
    if (referer) {
      try {
        const refHost = new URL(referer).hostname.replace(/^www\./, '');
        const reqHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].split(':')[0].trim();
        if (refHost && refHost !== reqHost) {
          sourceLink = refHost.slice(0, 60);
        }
      } catch {
        // Ignore malformed referer header
      }
    }
  }
  if (!sourceLink) sourceLink = 'Direct';

  return { deviceType, browserOs, sourceLink };
}

function recordLoginEvent(user: SafeUser, eventType: 'register' | 'login', req: Request): void {
  const location = [user.city, user.state].filter(Boolean).join(', ');
  const { deviceType, browserOs, sourceLink } = parseDeviceInfo(req, req.body?.entry_source);
  db.prepare(
    `INSERT INTO login_logs (user_id, email, full_name, college_name, location, event_type, device_type, browser_os, source_link)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(user.id, user.email, user.full_name, user.college_name, location, eventType, deviceType, browserOs, sourceLink);

  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
}

function replaceAppLogsForRecord(
  userId: number,
  recordId: number,
  usageDate: string,
  appLogs: ParsedAppLogInput[]
): void {
  db.prepare('DELETE FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ?').run(recordId, userId);
  const insertStmt = db.prepare(
    `INSERT INTO app_usage_logs (user_id, usage_record_id, usage_date, app_name, category, hours, is_betting_app)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const item of appLogs) {
    insertStmt.run(
      userId,
      recordId,
      usageDate,
      item.app_name,
      item.category,
      item.hours,
      item.is_betting_app ? 1 : 0
    );
  }
}

async function evaluateAndRecordAlerts(
  user: SafeUser,
  record: UsageRecord,
  appLogs: AppUsageLog[]
): Promise<{
  createdAlerts: Array<{ id: number; severity: string; title: string; message: string }>;
  autoSent: boolean;
}> {
  const createdAlerts: Array<{ id: number; severity: string; title: string; message: string }> = [];
  let autoSent = false;

  const flaggedBettingApps = appLogs.filter((a) => a.is_betting_app === 1);
  const bettingHours = Math.max(
    record.betting_apps || 0,
    flaggedBettingApps.reduce((s, a) => s + a.hours, 0)
  );

  if (bettingHours > 0) {
    const severity = bettingHours >= 1.0 ? 'high' : 'warning';
    const appList =
      flaggedBettingApps.length > 0
        ? ` (${flaggedBettingApps.map((a) => `${a.app_name} ${a.hours.toFixed(1)}h`).join(', ')})`
        : '';
    const title =
      severity === 'high'
        ? `High betting-app usage detected (${bettingHours.toFixed(1)}h)`
        : `Betting-app usage logged (${bettingHours.toFixed(1)}h)`;
    const message = `${user.full_name} logged ${bettingHours.toFixed(1)}h on betting/real-money gaming apps${appList} on ${record.usage_date}. A supportive wellbeing alert message is prepared.`;

    const existing = db
      .prepare(
        "SELECT id FROM alerts WHERE user_id = ? AND usage_date = ? AND category = 'betting_risk'"
      )
      .get(user.id, record.usage_date) as { id: number } | undefined;

    let alertId: number;
    if (existing) {
      db.prepare(
        `UPDATE alerts SET severity = ?, title = ?, message = ?, betting_hours = ?, total_hours = ?, status = 'open'
         WHERE id = ?`
      ).run(severity, title, message, bettingHours, record.total_hours, existing.id);
      alertId = existing.id;
    } else {
      const ins = db
        .prepare(
          `INSERT INTO alerts (user_id, usage_date, severity, category, title, message, betting_hours, total_hours, status)
           VALUES (?, ?, ?, 'betting_risk', ?, ?, ?, ?, 'open')`
        )
        .run(user.id, record.usage_date, severity, title, message, bettingHours, record.total_hours);
      alertId = Number(ins.lastInsertRowid);
    }

    createdAlerts.push({ id: alertId, severity, title, message });

    // Auto-dispatch or queue betting risk alert when user consented & creator has alerts enabled
    const globalAutoAlerts = getAppSetting(db, 'auto_dispatch_alerts', '1') === '1';
    if (user.alerts_consent && globalAutoAlerts) {
      const caps = getDispatchCapabilities();
      const score = computeWellbeingScore([record], user.daily_goal).score;
      const formatted = formatReportMessage(user, record, appLogs, score, true);
      const wantEmail = user.preferred_channel === 'email' || user.preferred_channel === 'both';
      const wantWa = user.preferred_channel === 'whatsapp' || user.preferred_channel === 'both';

      if (wantEmail) {
        const res = caps.emailApiReady
          ? await dispatchViaConfiguredProvider('email', user.email, formatted.subject, formatted.body)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until RESEND_API_KEY is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'email', 'betting_alert', ?, ?, ?, ?, ?)`
        ).run(
          user.id,
          null,
          user.email,
          formatted.subject,
          formatted.body,
          res.mode,
          res.delivered ? 'sent' : 'queued'
        );
        if (res.delivered) {
          autoSent = true;
          db.prepare("UPDATE alerts SET status = 'sent' WHERE id = ?").run(alertId);
        }
      }

      if (wantWa && user.phone_whatsapp) {
        const res = caps.whatsappApiReady
          ? await dispatchViaConfiguredProvider('whatsapp', user.phone_whatsapp, formatted.subject, formatted.body)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until WHATSAPP_TOKEN is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'whatsapp', 'betting_alert', ?, ?, ?, ?, ?)`
        ).run(
          user.id,
          null,
          user.phone_whatsapp,
          formatted.subject,
          formatted.body,
          res.mode,
          res.delivered ? 'sent' : 'queued'
        );
        if (res.delivered) {
          autoSent = true;
          db.prepare("UPDATE alerts SET status = 'sent' WHERE id = ?").run(alertId);
        }
      }

      // Gold Plan: notify trusted parent / family contact only when explicitly consented
      if (hasTierAccess(user.effective_plan_tier, 'gold') && user.parent_auto_alerts) {
        const mentorLabel = user.mentor_name || 'Trusted Contact';
        const mentorSubject = `HA DigitalWell Support Alert for ${user.full_name}`;
        const mentorBody = [
          `Hi ${mentorLabel},`,
          '',
          `You are listed as ${user.full_name}'s trusted wellbeing contact on HA DigitalWell.`,
          `On ${record.usage_date}, ${user.full_name} voluntarily logged ${bettingHours.toFixed(1)}h on betting/real-money gaming apps${appList}.`,
          '',
          `A calm, supportive conversation can make a real difference. Please check in gently when appropriate.`,
          '',
          `— HA DigitalWell Gold Safety Alerts`,
        ].join('\n');

        if (user.mentor_email) {
          const res = caps.emailApiReady
            ? await dispatchViaConfiguredProvider('email', user.mentor_email, mentorSubject, mentorBody)
            : { delivered: false, mode: 'manual_link' as const, note: 'Queued until RESEND_API_KEY is configured.' };
          db.prepare(
            `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
             VALUES (?, ?, 'email', 'mentor_alert', ?, ?, ?, ?, ?)`
          ).run(
            user.id,
            null,
            user.mentor_email,
            mentorSubject,
            mentorBody,
            res.mode,
            res.delivered ? 'sent' : 'queued'
          );
          if (res.delivered) autoSent = true;
        }

        if (user.mentor_whatsapp) {
          const res = caps.whatsappApiReady
            ? await dispatchViaConfiguredProvider('whatsapp', user.mentor_whatsapp, mentorSubject, mentorBody)
            : { delivered: false, mode: 'manual_link' as const, note: 'Queued until WHATSAPP_TOKEN is configured.' };
          db.prepare(
            `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
             VALUES (?, ?, 'whatsapp', 'mentor_alert', ?, ?, ?, ?, ?)`
          ).run(
            user.id,
            null,
            user.mentor_whatsapp,
            mentorSubject,
            mentorBody,
            res.mode,
            res.delivered ? 'sent' : 'queued'
          );
          if (res.delivered) autoSent = true;
        }
      }
    }
  } else {
    // Premium & Gold: automatically send or queue daily summary report whenever a usage log is saved
    const globalAutoReports = getAppSetting(db, 'auto_dispatch_on_log', '1') === '1';
    if (
      globalAutoReports &&
      user.auto_send_reports &&
      hasTierAccess(user.effective_plan_tier, 'premium')
    ) {
      const caps = getDispatchCapabilities();
      const recent = db
        .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC LIMIT 7')
        .all(user.id) as unknown as UsageRecord[];
      const score = computeWellbeingScore(recent, user.daily_goal).score;
      const formatted = formatReportMessage(user, record, appLogs, score, false);
      const wantEmail = user.preferred_channel === 'email' || user.preferred_channel === 'both';
      const wantWa = user.preferred_channel === 'whatsapp' || user.preferred_channel === 'both';

      if (wantEmail) {
        const res = caps.emailApiReady
          ? await dispatchViaConfiguredProvider('email', user.email, formatted.subject, formatted.body)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until RESEND_API_KEY is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'email', 'auto_daily_report', ?, ?, ?, ?, ?)`
        ).run(
          user.id,
          null,
          user.email,
          formatted.subject,
          formatted.body,
          res.mode,
          res.delivered ? 'sent' : 'queued'
        );
        if (res.delivered) autoSent = true;
      }

      if (wantWa && user.phone_whatsapp) {
        const res = caps.whatsappApiReady
          ? await dispatchViaConfiguredProvider('whatsapp', user.phone_whatsapp, formatted.subject, formatted.body)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until WHATSAPP_TOKEN is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'whatsapp', 'auto_daily_report', ?, ?, ?, ?, ?)`
        ).run(
          user.id,
          null,
          user.phone_whatsapp,
          formatted.subject,
          formatted.body,
          res.mode,
          res.delivered ? 'sent' : 'queued'
        );
        if (res.delivered) autoSent = true;
      }
    }

    // Gold Plan: optional consented parent/family summary or over-goal alert
    const isOverGoal = record.total_hours > user.daily_goal;
    const shouldNotifyParent =
      hasTierAccess(user.effective_plan_tier, 'gold') &&
      user.parent_auto_alerts &&
      (user.mentor_email || user.mentor_whatsapp) &&
      (user.parent_notify_mode === 'daily_and_alerts' || isOverGoal);

    if (shouldNotifyParent) {
      const caps = getDispatchCapabilities();
      const mentorLabel = user.mentor_name || 'Parent / Family';
      const parentSubject = isOverGoal
        ? `HA DigitalWell Daily Limit Alert — ${user.full_name}`
        : `HA DigitalWell Daily Screen-Time Summary — ${user.full_name}`;
      const appSummaryLines =
        appLogs.length > 0
          ? ['', 'Top Apps Logged:', ...appLogs.slice(0, 8).map((a) => `- ${a.app_name}: ${a.hours.toFixed(1)}h (${a.category})`)]
          : [];
      const parentBody = [
        `Hi ${mentorLabel},`,
        '',
        `You are receiving this summary with ${user.full_name}'s explicit permission on HA DigitalWell.`,
        `Date: ${record.usage_date}`,
        `Total Screen Time: ${record.total_hours.toFixed(1)}h (Daily Goal: ${user.daily_goal.toFixed(1)}h)`,
        `Education: ${record.education.toFixed(1)}h | Social: ${record.social_media.toFixed(1)}h | Gaming: ${record.gaming.toFixed(1)}h | Entertainment: ${record.entertainment.toFixed(1)}h`,
        ...appSummaryLines,
        ...(isOverGoal ? ['', `Note: Daily screen time exceeded the goal of ${user.daily_goal.toFixed(1)}h.`] : []),
        '',
        '— HA DigitalWell Family Updates (Shared Summary Totals Only)',
      ].join('\n');

      if (user.mentor_email) {
        const res = caps.emailApiReady
          ? await dispatchViaConfiguredProvider('email', user.mentor_email, parentSubject, parentBody)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until RESEND_API_KEY is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'email', 'mentor_alert', ?, ?, ?, ?, ?)`
        ).run(user.id, null, user.mentor_email, parentSubject, parentBody, res.mode, res.delivered ? 'sent' : 'queued');
        if (res.delivered) autoSent = true;
      }

      if (user.mentor_whatsapp) {
        const res = caps.whatsappApiReady
          ? await dispatchViaConfiguredProvider('whatsapp', user.mentor_whatsapp, parentSubject, parentBody)
          : { delivered: false, mode: 'manual_link' as const, note: 'Queued until WHATSAPP_TOKEN is configured.' };
        db.prepare(
          `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
           VALUES (?, ?, 'whatsapp', 'mentor_alert', ?, ?, ?, ?, ?)`
        ).run(user.id, null, user.mentor_whatsapp, parentSubject, parentBody, res.mode, res.delivered ? 'sent' : 'queued');
        if (res.delivered) autoSent = true;
      }
    }
  }

  return { createdAlerts, autoSent };
}

function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

const asyncHandler =
  (fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void> | void): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req as AuthedRequest, res, next)).catch(next);
  };

const authBuckets = new Map<string, { count: number; resetAt: number }>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 30;
const authCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of authBuckets) {
    if (entry.resetAt <= now) authBuckets.delete(key);
  }
}, 5 * 60 * 1000);
authCleanupTimer.unref?.();

function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const key = `${req.path}:${ip}`;
  const now = Date.now();
  const current = authBuckets.get(key);
  if (!current || current.resetAt <= now) {
    authBuckets.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    next();
    return;
  }
  if (current.count >= AUTH_MAX_ATTEMPTS) {
    const retrySec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    return;
  }
  current.count += 1;
  next();
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '250kb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: 'sqlite' });
});

app.get('/api/share-config', (req, res) => {
  const configured = (process.env.SHARED_APP_URL || process.env.APP_URL || '').trim();
  const normalizeShareUrl = (raw: string): string => {
    try {
      const parsed = new URL(raw);
      if (parsed.hostname.startsWith('ais-dev-')) {
        parsed.hostname = parsed.hostname.replace(/^ais-dev-/, 'ais-pre-');
      }
      return parsed.origin;
    } catch {
      return '';
    }
  };

  let shareUrl = configured ? normalizeShareUrl(configured) : '';
  if (!shareUrl || shareUrl.includes('MY_APP_URL') || shareUrl.includes('localhost') || shareUrl.includes('127.0.0.1')) {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    if (host) {
      shareUrl = normalizeShareUrl(`${forwardedProto}://${host}`) || `${forwardedProto}://${host}`;
    }
  }

  res.json({
    share_url: shareUrl,
    app_name: 'HA DigitalWell',
    tagline: 'Take Control of Your Screen. Take Control of Your Life.',
  });
});

// Register
app.post('/api/auth/register', authRateLimit, (req, res) => {
  if (!checkSameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Request origin validation failed.' });
    return;
  }

  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const collegeName = typeof req.body?.college_name === 'string' ? req.body.college_name.trim() : '';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 80) : '';
  const state = typeof req.body?.state === 'string' ? req.body.state.trim().slice(0, 80) : '';
  const preferredChannel =
    req.body?.preferred_channel === 'whatsapp' || req.body?.preferred_channel === 'both'
      ? req.body.preferred_channel
      : 'email';
  const alertsConsent = req.body?.alerts_consent === undefined ? 1 : req.body.alerts_consent ? 1 : 0;

  const phoneRes = validateOptionalPhone(req.body?.phone_whatsapp);
  if ('error' in phoneRes) {
    res.status(400).json({ error: phoneRes.error });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirm_password === 'string' ? req.body.confirm_password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid student email address.' });
    return;
  }
  if (collegeName.length < 2 || collegeName.length > 160) {
    res.status(400).json({ error: 'Please select or enter your college name.' });
    return;
  }
  const pwdErr = validatePasswordStrength(password);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (existing) {
    res.status(409).json({ error: 'An account with that email address already exists.' });
    return;
  }

  const role: 'admin' | 'student' = email === getAdminEmail() ? 'admin' : 'student';
  const passwordHash = hashPassword(password);
  const insertRes = db
    .prepare(
      `INSERT INTO users
       (full_name, email, college_name, city, state, phone_whatsapp, preferred_channel, alerts_consent, role, password_hash, daily_goal, theme_preference)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.0, 'light')`
    )
    .run(
      fullName,
      email,
      collegeName,
      city,
      state,
      phoneRes.value,
      preferredChannel,
      alertsConsent,
      role,
      passwordHash
    );

  const userId = Number(insertRes.lastInsertRowid);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUser;
  const safeUser = toSafeUser(userRow);
  recordLoginEvent(safeUser, 'register', req);
  const csrfToken = createSession(res, req, userId, true);

  res.status(201).json({
    user: safeUser,
    csrfToken,
    message: 'Successfully created the account.',
  });
});

// Login
app.post('/api/auth/login', authRateLimit, (req, res) => {
  if (!checkSameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Request origin validation failed.' });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rememberMe = Boolean(req.body?.remember_me);

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Please enter both a valid email address and password.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as DbUser | undefined;
  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Incorrect email address or password.' });
    return;
  }

  // Strictly sync admin role with configured creator email only
  const expectedRole: 'admin' | 'student' =
    userRow.email.toLowerCase() === getAdminEmail() ? 'admin' : 'student';
  if (userRow.role !== expectedRole) {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(expectedRole, userRow.id);
    userRow.role = expectedRole;
  }

  const safeUser = toSafeUser(userRow);
  recordLoginEvent(safeUser, 'login', req);
  const csrfToken = createSession(res, req, userRow.id, rememberMe);

  res.json({
    user: safeUser,
    csrfToken,
    message: `Welcome back, ${userRow.full_name}.`,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const session = getSessionFromRequest(req);
  if (session) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(session.tokenHash);
  }
  clearSessionCookie(res, req);
  res.json({ message: 'Signed out successfully.' });
});

app.get('/api/auth/me', (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.json({ user: null, csrfToken: null });
    return;
  }
  res.json({ user: session.user, csrfToken: session.csrfToken });
});

// Dashboard
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const today = getTodayIso();
  const weekStart = shiftIsoDate(today, -6);

  const allRecords = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
    .all(user.id) as unknown as UsageRecord[];

  const todayRecord = allRecords.find((r) => r.usage_date === today) ?? null;
  const totalToday = todayRecord ? Math.round(todayRecord.total_hours * 100) / 100 : 0;
  const remainingGoal = Math.round((user.daily_goal - totalToday) * 100) / 100;

  const todayAppLogs = todayRecord
    ? (db
        .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
        .all(todayRecord.id, user.id) as unknown as AppUsageLog[])
    : [];

  const weekMap = new Map<string, UsageRecord>();
  for (const r of allRecords) {
    if (r.usage_date >= weekStart && r.usage_date <= today) {
      weekMap.set(r.usage_date, r);
    }
  }

  const weeklySeries = [];
  for (let i = 0; i < 7; i++) {
    const dt = shiftIsoDate(weekStart, i);
    const rec = weekMap.get(dt);
    weeklySeries.push({
      date: dt,
      total: rec ? Math.round(rec.total_hours * 100) / 100 : 0,
      education: rec ? Math.round(rec.education * 100) / 100 : 0,
      social_media: rec ? Math.round(rec.social_media * 100) / 100 : 0,
      gaming: rec ? Math.round(rec.gaming * 100) / 100 : 0,
      betting_apps: rec ? Math.round((rec.betting_apps || 0) * 100) / 100 : 0,
      entertainment: rec ? Math.round(rec.entertainment * 100) / 100 : 0,
      goal: user.daily_goal,
    });
  }

  const wellbeing = computeWellbeingScore(allRecords, user.daily_goal);
  const recommendations = generateRecommendations(allRecords, todayRecord, user.daily_goal);
  const totalLoggedDays = allRecords.length;
  const avgDailyHours =
    totalLoggedDays > 0
      ? Math.round((allRecords.reduce((s, r) => s + r.total_hours, 0) / totalLoggedDays) * 10) / 10
      : 0;

  const openAlerts = db
    .prepare("SELECT * FROM alerts WHERE user_id = ? AND status != 'resolved' ORDER BY created_at DESC LIMIT 5")
    .all(user.id);

  res.json({
    today,
    dailyGoal: user.daily_goal,
    todayRecord,
    todayAppLogs,
    totalToday,
    remainingGoal,
    avgDailyHours,
    totalLoggedDays,
    wellbeing,
    weeklySeries,
    recentActivity: allRecords.slice(0, 6),
    recommendations,
    openAlerts,
    dispatchCapabilities: getDispatchCapabilities(),
  });
});

// Student self-send report via Email / WhatsApp
app.post('/api/reports/send', requireAuth, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const user = req.user!;
  const channel: 'email' | 'whatsapp' = req.body?.channel === 'whatsapp' ? 'whatsapp' : 'email';

  const latestRecord = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC LIMIT 1')
    .get(user.id) as unknown as UsageRecord | undefined;

  const allRecords = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC LIMIT 7')
    .all(user.id) as unknown as UsageRecord[];

  const appLogs = latestRecord
    ? (db
        .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
        .all(latestRecord.id, user.id) as unknown as AppUsageLog[])
    : [];

  const score = computeWellbeingScore(allRecords, user.daily_goal).score;
  const isBettingAlert = Boolean(latestRecord && (latestRecord.betting_apps || 0) > 0);
  const formatted = formatReportMessage(user, latestRecord ?? null, appLogs, score, isBettingAlert);

  if (channel === 'whatsapp' && !user.phone_whatsapp) {
    res.status(400).json({ error: 'Please add your WhatsApp number in Profile or Settings first.' });
    return;
  }

  const recipient = channel === 'whatsapp' ? user.phone_whatsapp : user.email;
  const dispatch = await dispatchViaConfiguredProvider(channel, recipient, formatted.subject, formatted.body);

  db.prepare(
    `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user.id,
    user.id,
    channel,
    isBettingAlert ? 'betting_alert' : 'screen_time_report',
    recipient,
    formatted.subject,
    formatted.body,
    dispatch.mode,
    dispatch.delivered ? 'sent' : 'ready'
  );

  res.json({
    delivered: dispatch.delivered,
    mode: dispatch.mode,
    note: dispatch.note,
    subject: formatted.subject,
    body: formatted.body,
    mailtoUrl: buildMailtoUrl(user.email, formatted.subject, formatted.body),
    whatsappUrl: user.phone_whatsapp ? buildWhatsAppUrl(user.phone_whatsapp, formatted.body) : null,
  });
}));

// Explicit usage-monitoring permission & connected device sync management
app.get('/api/consent', requireAuth, (req: AuthedRequest, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as DbUser | undefined;
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const safe = toSafeUser(user);
  res.json({
    usage_monitoring_consent: safe.usage_monitoring_consent,
    usage_consent_updated_at: safe.usage_consent_updated_at,
    usage_sync_scope: safe.usage_sync_scope,
    has_sync_key: safe.has_sync_key,
    sync_endpoint: '/api/sync/usage',
  });
});

app.put('/api/consent', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const granted = Boolean(req.body?.granted);
  const scope: 'totals_only' | 'apps_and_categories' =
    req.body?.scope === 'totals_only' ? 'totals_only' : 'apps_and_categories';
  const nowIso = new Date().toISOString();

  if (granted) {
    db.prepare(
      `UPDATE users
       SET usage_monitoring_consent = 1,
           usage_sync_scope = ?,
           usage_consent_updated_at = ?
       WHERE id = ?`
    ).run(scope, nowIso, req.user!.id);
  } else {
    // Revoking permission immediately invalidates any connected device sync key.
    db.prepare(
      `UPDATE users
       SET usage_monitoring_consent = 0,
           usage_sync_scope = ?,
           usage_consent_updated_at = ?,
           sync_token_hash = NULL
       WHERE id = ?`
    ).run(scope, nowIso, req.user!.id);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as unknown as DbUser;
  res.json({
    user: toSafeUser(updated),
    message: granted
      ? 'Usage sync permission enabled. Passwords, private messages, and screen contents are never collected.'
      : 'Usage sync permission revoked and any active device sync key has been disabled.',
  });
});

app.post('/api/consent/sync-key', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as DbUser | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (!userRow.usage_monitoring_consent) {
    res.status(403).json({
      error: 'Please grant usage sync permission before generating a device sync key.',
    });
    return;
  }
  const rawKey = `hadw_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = hashToken(rawKey);
  db.prepare('UPDATE users SET sync_token_hash = ? WHERE id = ?').run(keyHash, userRow.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUser;
  res.status(201).json({
    sync_key: rawKey,
    user: toSafeUser(updated),
    message: 'Device sync key created. Copy it now—it is stored only as a secure hash and will not be shown again.',
  });
});

app.delete('/api/consent/sync-key', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  db.prepare('UPDATE users SET sync_token_hash = NULL WHERE id = ?').run(req.user!.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as unknown as DbUser;
  res.json({
    user: toSafeUser(updated),
    message: 'Device sync key revoked.',
  });
});

// Permission-gated companion sync ingestion (strictly usage totals only; never accepts passwords/messages/content)
app.post('/api/sync/usage', authRateLimit, asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  const rawKey =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  if (!rawKey || !rawKey.startsWith('hadw_') || rawKey.length < 24) {
    res.status(401).json({ error: 'Missing or invalid device sync key.' });
    return;
  }

  const candidateHash = hashToken(rawKey);
  const userRow = db
    .prepare('SELECT * FROM users WHERE sync_token_hash = ?')
    .get(candidateHash) as DbUser | undefined;
  if (!userRow || !userRow.sync_token_hash) {
    res.status(401).json({ error: 'Device sync key is invalid or has been revoked.' });
    return;
  }

  const a = Buffer.from(candidateHash);
  const b = Buffer.from(userRow.sync_token_hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Device sync key verification failed.' });
    return;
  }

  if (!userRow.usage_monitoring_consent) {
    res.status(403).json({ error: 'User has revoked usage sync permission.' });
    return;
  }

  // Strictly allow-list only date, category durations, and (if consented) app name/duration rows.
  const body = req.body ?? {};
  const allowApps = userRow.usage_sync_scope !== 'totals_only';
  const sanitizedInput = {
    usage_date: body.usage_date,
    social_media: body.social_media,
    gaming: body.gaming,
    betting_apps: body.betting_apps,
    education: body.education,
    entertainment: body.entertainment,
    communication: body.communication,
    other: body.other,
    app_logs: allowApps && Array.isArray(body.app_logs) ? body.app_logs : [],
  };

  const validation = validateUsageBody(sanitizedInput);
  if ('error' in validation) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const data = validation.data!;
  const existing = db
    .prepare('SELECT id FROM usage_records WHERE user_id = ? AND usage_date = ?')
    .get(userRow.id, data.usage_date) as { id: number } | undefined;

  let recordId: number;
  if (existing) {
    db.prepare(
      `UPDATE usage_records
       SET social_media = ?, gaming = ?, betting_apps = ?, education = ?, entertainment = ?,
           communication = ?, other = ?, total_hours = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(
      data.social_media,
      data.gaming,
      data.betting_apps,
      data.education,
      data.entertainment,
      data.communication,
      data.other,
      data.total_hours,
      existing.id,
      userRow.id
    );
    recordId = existing.id;
  } else {
    const insertRes = db
      .prepare(
        `INSERT INTO usage_records
         (user_id, usage_date, social_media, gaming, betting_apps, education, entertainment, communication, other, total_hours)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userRow.id,
        data.usage_date,
        data.social_media,
        data.gaming,
        data.betting_apps,
        data.education,
        data.entertainment,
        data.communication,
        data.other,
        data.total_hours
      );
    recordId = Number(insertRes.lastInsertRowid);
  }

  replaceAppLogsForRecord(userRow.id, recordId, data.usage_date, allowApps ? data.appLogs : []);

  const savedRecord = db
    .prepare('SELECT * FROM usage_records WHERE id = ? AND user_id = ?')
    .get(recordId, userRow.id) as unknown as UsageRecord;
  const savedAppLogs = db
    .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
    .all(recordId, userRow.id) as unknown as AppUsageLog[];
  const safeUser = toSafeUser(userRow);
  const alertOutcome = await evaluateAndRecordAlerts(safeUser, savedRecord, savedAppLogs);

  res.status(existing ? 200 : 201).json({
    synced: true,
    scope: safeUser.usage_sync_scope,
    usage_date: savedRecord.usage_date,
    total_hours: savedRecord.total_hours,
    apps_synced: savedAppLogs.length,
    alertsTriggered: alertOutcome.createdAlerts,
  });
}));

// Usage list
app.get('/api/usage', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';

  const conditions: string[] = ['user_id = ?'];
  const params: Array<string | number> = [user.id];

  if (fromDate && isValidIsoDate(fromDate)) {
    conditions.push('usage_date >= ?');
    params.push(fromDate);
  }
  if (toDate && isValidIsoDate(toDate)) {
    conditions.push('usage_date <= ?');
    params.push(toDate);
  }
  if (search) {
    conditions.push('(usage_date LIKE ?)');
    params.push(`%${search}%`);
  }

  const sortSqlMap: Record<string, string> = {
    date_desc: 'usage_date DESC',
    date_asc: 'usage_date ASC',
    total_desc: 'total_hours DESC, usage_date DESC',
    total_asc: 'total_hours ASC, usage_date DESC',
  };
  const orderBy = sortSqlMap[sort] ?? 'usage_date DESC';

  const records = db
    .prepare(`SELECT * FROM usage_records WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy}`)
    .all(...params) as unknown as UsageRecord[];

  const today = getTodayIso();
  const weekStart = shiftIsoDate(today, -6);
  const monthStart = shiftIsoDate(today, -29);
  const allUserRecords = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ?')
    .all(user.id) as unknown as UsageRecord[];

  const weekRecords = allUserRecords.filter((r) => r.usage_date >= weekStart && r.usage_date <= today);
  const monthRecords = allUserRecords.filter((r) => r.usage_date >= monthStart && r.usage_date <= today);
  const sum = (list: UsageRecord[], key: keyof UsageRecord) =>
    Math.round(list.reduce((acc, r) => acc + Number(r[key] || 0), 0) * 10) / 10;

  res.json({
    records,
    summaries: {
      weekly: {
        days: weekRecords.length,
        total: sum(weekRecords, 'total_hours'),
        education: sum(weekRecords, 'education'),
        average: weekRecords.length ? Math.round((sum(weekRecords, 'total_hours') / weekRecords.length) * 10) / 10 : 0,
      },
      monthly: {
        days: monthRecords.length,
        total: sum(monthRecords, 'total_hours'),
        education: sum(monthRecords, 'education'),
        average: monthRecords.length ? Math.round((sum(monthRecords, 'total_hours') / monthRecords.length) * 10) / 10 : 0,
      },
    },
  });
});

app.get('/api/usage/by-date/:date', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const dateParam = String(req.params.date ?? '');
  if (!isValidIsoDate(dateParam)) {
    res.status(400).json({ error: 'Invalid date format.' });
    return;
  }
  const record = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? AND usage_date = ?')
    .get(user.id, dateParam) as unknown as UsageRecord | undefined;
  const appLogs = record
    ? (db
        .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
        .all(record.id, user.id) as unknown as AppUsageLog[])
    : [];
  res.json({ record: record ?? null, appLogs });
});

app.get('/api/usage/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const record = db
    .prepare('SELECT * FROM usage_records WHERE id = ? AND user_id = ?')
    .get(id, user.id) as unknown as UsageRecord | undefined;
  if (!record) {
    res.status(404).json({ error: 'Usage record not found.' });
    return;
  }
  const appLogs = db
    .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
    .all(record.id, user.id) as unknown as AppUsageLog[];
  res.json({ record, appLogs });
});

// Create usage record + per-app logs + automatic betting risk alert evaluation
app.post('/api/usage', requireAuth, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const user = req.user!;
  const validation = validateUsageBody(req.body ?? {});
  if ('error' in validation) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const data = validation.data!;
  const overwrite = Boolean(req.body?.overwrite);

  const existing = db
    .prepare('SELECT id FROM usage_records WHERE user_id = ? AND usage_date = ?')
    .get(user.id, data.usage_date) as { id: number } | undefined;

  if (existing && !overwrite) {
    res.status(409).json({
      error: `A record already exists for ${data.usage_date}. Confirm update to overwrite it.`,
      existingId: existing.id,
    });
    return;
  }

  let recordId: number;
  if (existing && overwrite) {
    db.prepare(
      `UPDATE usage_records
       SET social_media = ?, gaming = ?, betting_apps = ?, education = ?, entertainment = ?,
           communication = ?, other = ?, total_hours = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(
      data.social_media,
      data.gaming,
      data.betting_apps,
      data.education,
      data.entertainment,
      data.communication,
      data.other,
      data.total_hours,
      existing.id,
      user.id
    );
    recordId = existing.id;
  } else {
    const insertRes = db
      .prepare(
        `INSERT INTO usage_records
         (user_id, usage_date, social_media, gaming, betting_apps, education, entertainment, communication, other, total_hours)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        data.usage_date,
        data.social_media,
        data.gaming,
        data.betting_apps,
        data.education,
        data.entertainment,
        data.communication,
        data.other,
        data.total_hours
      );
    recordId = Number(insertRes.lastInsertRowid);
  }

  replaceAppLogsForRecord(user.id, recordId, data.usage_date, data.appLogs);

  const savedRecord = db
    .prepare('SELECT * FROM usage_records WHERE id = ? AND user_id = ?')
    .get(recordId, user.id) as unknown as UsageRecord;
  const savedAppLogs = db
    .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
    .all(recordId, user.id) as unknown as AppUsageLog[];

  const alertOutcome = await evaluateAndRecordAlerts(user, savedRecord, savedAppLogs);

  res.status(existing ? 200 : 201).json({
    record: savedRecord,
    appLogs: savedAppLogs,
    alertsTriggered: alertOutcome.createdAlerts,
    autoAlertSent: alertOutcome.autoSent,
    message: existing
      ? `Updated usage record for ${data.usage_date}.`
      : `Saved usage record for ${data.usage_date}.`,
  });
}));

// Update usage record
app.put('/api/usage/:id', requireAuth, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const target = db
    .prepare('SELECT id, usage_date FROM usage_records WHERE id = ? AND user_id = ?')
    .get(id, user.id) as { id: number; usage_date: string } | undefined;

  if (!target) {
    res.status(404).json({ error: 'Usage record not found.' });
    return;
  }

  const validation = validateUsageBody(req.body ?? {});
  if ('error' in validation) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const data = validation.data!;

  if (data.usage_date !== target.usage_date) {
    const conflict = db
      .prepare('SELECT id FROM usage_records WHERE user_id = ? AND usage_date = ? AND id != ?')
      .get(user.id, data.usage_date, id) as { id: number } | undefined;
    if (conflict) {
      res.status(409).json({ error: `Another record already exists for ${data.usage_date}.` });
      return;
    }
  }

  db.prepare(
    `UPDATE usage_records
     SET usage_date = ?, social_media = ?, gaming = ?, betting_apps = ?, education = ?, entertainment = ?,
         communication = ?, other = ?, total_hours = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    data.usage_date,
    data.social_media,
    data.gaming,
    data.betting_apps,
    data.education,
    data.entertainment,
    data.communication,
    data.other,
    data.total_hours,
    id,
    user.id
  );

  replaceAppLogsForRecord(user.id, id, data.usage_date, data.appLogs);

  const updated = db
    .prepare('SELECT * FROM usage_records WHERE id = ? AND user_id = ?')
    .get(id, user.id) as unknown as UsageRecord;
  const savedAppLogs = db
    .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
    .all(id, user.id) as unknown as AppUsageLog[];

  const alertOutcome = await evaluateAndRecordAlerts(user, updated, savedAppLogs);

  res.json({
    record: updated,
    appLogs: savedAppLogs,
    alertsTriggered: alertOutcome.createdAlerts,
    autoAlertSent: alertOutcome.autoSent,
    message: `Updated usage record for ${data.usage_date}.`,
  });
}));

app.delete('/api/usage/:id', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const delRes = db.prepare('DELETE FROM usage_records WHERE id = ? AND user_id = ?').run(id, user.id);
  if (delRes.changes === 0) {
    res.status(404).json({ error: 'Usage record not found.' });
    return;
  }
  res.json({ message: 'Usage record deleted.' });
});

app.get('/api/analytics', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const rawDays = Number(req.query.days);
  const days = rawDays === 30 || rawDays === 90 ? rawDays : 7;
  const allRecords = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
    .all(user.id) as unknown as UsageRecord[];
  res.json(buildAnalyticsPayload(allRecords, days, user.daily_goal));
});

app.get('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.put('/api/profile', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const collegeName = typeof req.body?.college_name === 'string' ? req.body.college_name.trim() : '';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 80) : '';
  const state = typeof req.body?.state === 'string' ? req.body.state.trim().slice(0, 80) : '';
  const preferredChannel =
    req.body?.preferred_channel === 'whatsapp' || req.body?.preferred_channel === 'both'
      ? req.body.preferred_channel
      : 'email';
  const alertsConsent = req.body?.alerts_consent === undefined ? (user.alerts_consent ? 1 : 0) : req.body.alerts_consent ? 1 : 0;

  const phoneRes = validateOptionalPhone(req.body?.phone_whatsapp);
  if ('error' in phoneRes) {
    res.status(400).json({ error: phoneRes.error });
    return;
  }

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (collegeName.length < 2 || collegeName.length > 160) {
    res.status(400).json({ error: 'College name must be between 2 and 160 characters.' });
    return;
  }

  if (email !== user.email.toLowerCase()) {
    const conflict = db
      .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
      .get(email, user.id) as { id: number } | undefined;
    if (conflict) {
      res.status(409).json({ error: 'Another account is already using that email address.' });
      return;
    }
  }

  db.prepare(
    `UPDATE users
     SET full_name = ?, email = ?, college_name = ?, city = ?, state = ?, phone_whatsapp = ?, preferred_channel = ?, alerts_consent = ?
     WHERE id = ?`
  ).run(
    fullName,
    email,
    collegeName,
    city,
    state,
    phoneRes.value,
    preferredChannel,
    alertsConsent,
    user.id
  );

  const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUser;
  res.json({ user: toSafeUser(updatedRow), message: 'Profile updated successfully.' });
});

app.put('/api/profile/password', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const currentPassword = typeof req.body?.current_password === 'string' ? req.body.current_password : '';
  const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';
  const confirmPassword = typeof req.body?.confirm_password === 'string' ? req.body.confirm_password : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Please complete all password fields.' });
    return;
  }

  const userRow = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as
    | { password_hash: string }
    | undefined;
  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    res.status(400).json({ error: 'Your current password is incorrect.' });
    return;
  }

  const pwdErr = validatePasswordStrength(newPassword);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, req.sessionTokenHash);
  }
  res.json({ message: 'Password updated successfully.' });
});

app.put('/api/settings', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  let nextGoal = user.daily_goal;
  if (req.body?.daily_goal !== undefined) {
    const num = Number(req.body.daily_goal);
    if (!Number.isFinite(num) || num < 0.5 || num > 18) {
      res.status(400).json({ error: 'Daily screen-time goal must be between 0.5 and 18 hours.' });
      return;
    }
    nextGoal = Math.round(num * 10) / 10;
  }

  let nextTheme: 'light' | 'dark' = user.theme_preference;
  if (req.body?.theme_preference !== undefined) {
    if (req.body.theme_preference !== 'light' && req.body.theme_preference !== 'dark') {
      res.status(400).json({ error: 'Theme preference must be light or dark.' });
      return;
    }
    nextTheme = req.body.theme_preference;
  }

  let nextPhone = user.phone_whatsapp;
  if (req.body?.phone_whatsapp !== undefined) {
    const phoneRes = validateOptionalPhone(req.body.phone_whatsapp);
    if ('error' in phoneRes) {
      res.status(400).json({ error: phoneRes.error });
      return;
    }
    nextPhone = phoneRes.value;
  }

  const nextChannel =
    req.body?.preferred_channel === 'whatsapp' || req.body?.preferred_channel === 'both' || req.body?.preferred_channel === 'email'
      ? req.body.preferred_channel
      : user.preferred_channel;

  const nextConsent =
    req.body?.alerts_consent === undefined ? (user.alerts_consent ? 1 : 0) : req.body.alerts_consent ? 1 : 0;

  const nextAutoReports =
    req.body?.auto_send_reports === undefined
      ? user.auto_send_reports
        ? 1
        : 0
      : req.body.auto_send_reports
      ? 1
      : 0;

  // Enforce plan-gated custom category limits (Premium & Gold)
  const isPremium = hasTierAccess(user.effective_plan_tier, 'premium');
  const isGold = hasTierAccess(user.effective_plan_tier, 'gold');

  const parseLimit = (raw: unknown, fallback: number, label: string): number | { error: string } => {
    if (raw === undefined) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 12) {
      return { error: `${label} must be between 0 and 12 hours.` };
    }
    return Math.round(n * 10) / 10;
  };

  let nextSocialLimit = user.social_limit;
  let nextGamingLimit = user.gaming_limit;
  let nextEntLimit = user.entertainment_limit;
  let nextBettingLimit = user.betting_limit;

  const updatingLimits =
    req.body?.social_limit !== undefined ||
    req.body?.gaming_limit !== undefined ||
    req.body?.entertainment_limit !== undefined ||
    req.body?.betting_limit !== undefined;

  if (updatingLimits && !isPremium) {
    res.status(403).json({ error: 'Custom category safety limits require a Premium or Gold plan.' });
    return;
  }

  if (updatingLimits) {
    const sRes = parseLimit(req.body?.social_limit, user.social_limit, 'Social media limit');
    if (typeof sRes === 'object') { res.status(400).json(sRes); return; }
    const gRes = parseLimit(req.body?.gaming_limit, user.gaming_limit, 'Gaming limit');
    if (typeof gRes === 'object') { res.status(400).json(gRes); return; }
    const eRes = parseLimit(req.body?.entertainment_limit, user.entertainment_limit, 'Entertainment limit');
    if (typeof eRes === 'object') { res.status(400).json(eRes); return; }
    const bRes = parseLimit(req.body?.betting_limit, user.betting_limit, 'Betting limit');
    if (typeof bRes === 'object') { res.status(400).json(bRes); return; }
    nextSocialLimit = sRes;
    nextGamingLimit = gRes;
    nextEntLimit = eRes;
    nextBettingLimit = bRes;
  }

  // Enforce Gold-gated trusted mentor / parent contact & explicit opt-in notifications
  let nextMentorName = user.mentor_name;
  let nextMentorEmail = user.mentor_email;
  let nextMentorWa = user.mentor_whatsapp;
  let nextParentAutoAlerts = user.parent_auto_alerts ? 1 : 0;
  let nextParentNotifyMode: 'alerts_only' | 'daily_and_alerts' = user.parent_notify_mode;

  const updatingMentor =
    req.body?.mentor_name !== undefined ||
    req.body?.mentor_email !== undefined ||
    req.body?.mentor_whatsapp !== undefined ||
    req.body?.parent_auto_alerts !== undefined ||
    req.body?.parent_notify_mode !== undefined;

  if (updatingMentor && !isGold) {
    res.status(403).json({ error: 'Trusted parent/mentor auto-alerts require the Gold Annual Pass.' });
    return;
  }

  if (updatingMentor) {
    if (typeof req.body?.mentor_name === 'string') {
      nextMentorName = req.body.mentor_name.trim().slice(0, 80);
    }
    if (typeof req.body?.mentor_email === 'string') {
      const mEmail = req.body.mentor_email.trim().toLowerCase();
      if (mEmail && !isValidEmail(mEmail)) {
        res.status(400).json({ error: 'Please enter a valid mentor/parent email address.' });
        return;
      }
      nextMentorEmail = mEmail;
    }
    if (req.body?.mentor_whatsapp !== undefined) {
      const mWaRes = validateOptionalPhone(req.body.mentor_whatsapp);
      if ('error' in mWaRes) {
        res.status(400).json({ error: mWaRes.error });
        return;
      }
      nextMentorWa = mWaRes.value;
    }
    if (req.body?.parent_auto_alerts !== undefined) {
      nextParentAutoAlerts = req.body.parent_auto_alerts ? 1 : 0;
    }
    if (req.body?.parent_notify_mode !== undefined) {
      nextParentNotifyMode =
        req.body.parent_notify_mode === 'daily_and_alerts' ? 'daily_and_alerts' : 'alerts_only';
    }
  }

  db.prepare(
    `UPDATE users
     SET daily_goal = ?, theme_preference = ?, phone_whatsapp = ?, preferred_channel = ?,
         alerts_consent = ?, auto_send_reports = ?,
         social_limit = ?, gaming_limit = ?, entertainment_limit = ?, betting_limit = ?,
         mentor_name = ?, mentor_email = ?, mentor_whatsapp = ?,
         parent_auto_alerts = ?, parent_notify_mode = ?
     WHERE id = ?`
  ).run(
    nextGoal,
    nextTheme,
    nextPhone,
    nextChannel,
    nextConsent,
    nextAutoReports,
    nextSocialLimit,
    nextGamingLimit,
    nextEntLimit,
    nextBettingLimit,
    nextMentorName,
    nextMentorEmail,
    nextMentorWa,
    nextParentAutoAlerts,
    nextParentNotifyMode,
    user.id
  );

  const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUser;
  res.json({ user: toSafeUser(updatedRow), message: 'Settings saved.' });
});

// ---------- PLANS, SUBSCRIPTIONS & UPI PAYMENT ORDERS ----------

app.get('/api/plans', (_req, res) => {
  res.json({
    plans: PLAN_LIST,
    paymentConfig: {
      upiId: getAppSetting(db, 'upi_id', ''),
      merchantName: getAppSetting(db, 'merchant_name', 'HA DigitalWell'),
    },
    dispatchCapabilities: getDispatchCapabilities(),
  });
});

app.get('/api/subscriptions/my', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const orders = db
    .prepare('SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(user.id);
  res.json({
    plan: {
      code: user.plan_code,
      tier: user.plan_tier,
      effectiveTier: user.effective_plan_tier,
      expiresAt: user.plan_expires_at,
      definition: PLAN_CATALOG[user.plan_code] ?? PLAN_CATALOG.free,
    },
    orders,
  });
});

app.post('/api/subscriptions/orders', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const rawPlan = req.body?.plan_code;
  if (!isPaidPlanCode(rawPlan)) {
    res.status(400).json({ error: 'Please select a valid offer: Premium (₹99 / ₹299) or Gold (₹999).' });
    return;
  }

  // Server-authoritative pricing: never trust client-submitted amount or duration
  const plan = PLAN_CATALOG[rawPlan];
  const orderRef = `HADW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const ins = db
    .prepare(
      `INSERT INTO payment_orders
       (order_ref, user_id, plan_code, plan_tier, plan_name, amount_inr, duration_days, payment_method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'upi', 'pending')`
    )
    .run(orderRef, user.id, plan.code, plan.tier, plan.name, plan.priceInr, plan.durationDays);

  const order = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({
    order,
    paymentConfig: {
      upiId: getAppSetting(db, 'upi_id', ''),
      merchantName: getAppSetting(db, 'merchant_name', 'HA DigitalWell'),
    },
    message: `Order ${orderRef} created for ${plan.name} (₹${plan.priceInr}).`,
  });
});

app.post('/api/subscriptions/orders/:id/submit', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }

  const utr = typeof req.body?.utr_reference === 'string' ? req.body.utr_reference.trim().slice(0, 64) : '';
  if (utr.length < 4) {
    res.status(400).json({ error: 'Please enter a valid UPI Transaction ID / UTR reference (at least 4 characters).' });
    return;
  }

  const order = db
    .prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ?')
    .get(id, user.id) as { id: number; status: string; order_ref: string } | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.status === 'approved') {
    res.status(400).json({ error: 'This order is already approved and active.' });
    return;
  }

  db.prepare(
    `UPDATE payment_orders
     SET utr_reference = ?, status = 'submitted', updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(utr, id, user.id);

  const updated = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(id);
  res.json({
    order: updated,
    message: `Payment reference submitted for ${order.order_ref}. Your membership will be activated shortly after verification.`,
  });
});

// ---------- FOCUS STUDIO & GOLD CERTIFICATE ----------

app.get('/api/focus', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const sessions = db
    .prepare('SELECT * FROM focus_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(user.id) as Array<{ duration_minutes: number; completed_date: string }>;

  const today = getTodayIso();
  const todayMinutes = sessions
    .filter((s) => s.completed_date === today)
    .reduce((sum, s) => sum + Number(s.duration_minutes || 0), 0);
  const totalMinutes = sessions.reduce((sum, s) => sum + Number(s.duration_minutes || 0), 0);

  const latestRecord = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC LIMIT 1')
    .get(user.id) as unknown as UsageRecord | undefined;

  res.json({
    sessions,
    todayMinutes,
    totalMinutes,
    totalSessions: sessions.length,
    effectiveTier: user.effective_plan_tier,
    limits: {
      dailyGoal: user.daily_goal,
      social: user.social_limit,
      gaming: user.gaming_limit,
      entertainment: user.entertainment_limit,
      betting: user.betting_limit,
    },
    latestRecord: latestRecord ?? null,
  });
});

app.post('/api/focus', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const subject =
    typeof req.body?.subject === 'string' && req.body.subject.trim()
      ? req.body.subject.trim().slice(0, 80)
      : 'Focused Study';
  const duration = Number(req.body?.duration_minutes);
  if (!Number.isInteger(duration) || duration < 5 || duration > 180) {
    res.status(400).json({ error: 'Focus duration must be between 5 and 180 minutes.' });
    return;
  }

  // Longer exam-sprint sessions (> 30 min) are a Premium / Gold feature
  if (duration > 30 && !hasTierAccess(user.effective_plan_tier, 'premium')) {
    res.status(403).json({ error: 'Deep-work & Exam Sprint sessions (over 30 min) require Premium or Gold.' });
    return;
  }

  const today = getTodayIso();
  const ins = db
    .prepare(
      'INSERT INTO focus_sessions (user_id, subject, duration_minutes, completed_date) VALUES (?, ?, ?, ?)'
    )
    .run(user.id, subject, duration, today);

  const session = db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ session, message: `Logged ${duration} min focus session.` });
});

app.delete('/api/focus/:id', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const del = db.prepare('DELETE FROM focus_sessions WHERE id = ? AND user_id = ?').run(id, user.id);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Focus session not found.' });
    return;
  }
  res.json({ message: 'Focus session removed.' });
});

app.get('/api/certificate', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const records = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
    .all(user.id) as unknown as UsageRecord[];
  const focusRow = db
    .prepare('SELECT COUNT(*) as sessions, COALESCE(SUM(duration_minutes), 0) as minutes FROM focus_sessions WHERE user_id = ?')
    .get(user.id) as { sessions: number; minutes: number };
  const wellbeing = computeWellbeingScore(records, user.daily_goal);
  const unlocked = hasTierAccess(user.effective_plan_tier, 'gold');

  res.json({
    unlocked,
    certificateId: `HADW-GOLD-${user.id.toString().padStart(4, '0')}`,
    studentName: user.full_name,
    collegeName: user.college_name,
    location: [user.city, user.state].filter(Boolean).join(', '),
    planTier: user.effective_plan_tier,
    totalLoggedDays: records.length,
    totalFocusMinutes: Number(focusRow.minutes || 0),
    wellbeingScore: wellbeing.score,
    issuedDate: getTodayIso(),
  });
});

// Export student's own records
app.get('/api/export', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  const records = db
    .prepare(
      `SELECT usage_date, social_media, gaming, betting_apps, education, entertainment, communication, other, total_hours, updated_at
       FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC`
    )
    .all(user.id) as unknown as Array<Record<string, string | number>>;

  if (format === 'csv') {
    const headers = [
      'usage_date',
      'social_media',
      'gaming',
      'betting_apps',
      'education',
      'entertainment',
      'communication',
      'other',
      'total_hours',
      'updated_at',
    ];
    const rows = [headers.join(','), ...records.map((r) => headers.map((h) => csvCell(r[h])).join(','))];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-usage.csv"');
    res.send(rows.join('\n'));
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-usage.json"');
  res.send(JSON.stringify({ exported_at: new Date().toISOString(), account: user, records }, null, 2));
});

// ---------- CREATOR / ADMIN ROUTES ----------

app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as DbUser[];
  const today = getTodayIso();

  const categoryTotals = {
    education: 0,
    social_media: 0,
    gaming: 0,
    betting_apps: 0,
    entertainment: 0,
    communication: 0,
    other: 0,
  };

  const studentRows = users.map((u) => {
    const safe = toSafeUser(u);
    const records = db
      .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
      .all(u.id) as unknown as UsageRecord[];
    for (const r of records) {
      categoryTotals.education += r.education || 0;
      categoryTotals.social_media += r.social_media || 0;
      categoryTotals.gaming += r.gaming || 0;
      categoryTotals.betting_apps += r.betting_apps || 0;
      categoryTotals.entertainment += r.entertainment || 0;
      categoryTotals.communication += r.communication || 0;
      categoryTotals.other += r.other || 0;
    }
    const latest = records[0] ?? null;
    const totalBettingHours = Math.round(records.reduce((s, r) => s + (r.betting_apps || 0), 0) * 10) / 10;
    const totalHoursAll = Math.round(records.reduce((s, r) => s + r.total_hours, 0) * 10) / 10;
    const score = computeWellbeingScore(records, u.daily_goal).score;
    const loginCount = (
      db.prepare('SELECT COUNT(*) as c FROM login_logs WHERE user_id = ?').get(u.id) as { c: number }
    ).c;
    const openAlertCount = (
      db.prepare("SELECT COUNT(*) as c FROM alerts WHERE user_id = ? AND status != 'resolved'").get(u.id) as {
        c: number;
      }
    ).c;

    const latestAppLogs = latest
      ? (db
          .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
          .all(latest.id, u.id) as unknown as AppUsageLog[])
      : [];

    const isBettingRisk = totalBettingHours > 0 || openAlertCount > 0;
    const formatted = formatReportMessage(safe, latest, latestAppLogs, score, isBettingRisk);

    return {
      ...safe,
      totalDaysLogged: records.length,
      totalHoursAll,
      totalBettingHours,
      latestRecord: latest,
      latestAppLogs,
      wellbeingScore: score,
      loginCount,
      openAlertCount,
      reportMailtoUrl: buildMailtoUrl(safe.email, formatted.subject, formatted.body),
      reportWhatsAppUrl: safe.phone_whatsapp ? buildWhatsAppUrl(safe.phone_whatsapp, formatted.body) : null,
      reportPreview: formatted.body,
    };
  });

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const roundedCategoryTotals = {
    education: round1(categoryTotals.education),
    social_media: round1(categoryTotals.social_media),
    gaming: round1(categoryTotals.gaming),
    betting_apps: round1(categoryTotals.betting_apps),
    entertainment: round1(categoryTotals.entertainment),
    communication: round1(categoryTotals.communication),
    other: round1(categoryTotals.other),
  };

  const loginLogs = db
    .prepare('SELECT * FROM login_logs ORDER BY created_at DESC LIMIT 200')
    .all();

  const rawAlerts = db
    .prepare(
      `SELECT a.*, u.full_name, u.email, u.college_name, u.phone_whatsapp, u.city, u.state
       FROM alerts a
       JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT 50`
    )
    .all() as unknown as Array<Record<string, unknown>>;

  const alerts = rawAlerts.map((a) => {
    const email = typeof a.email === 'string' ? a.email : '';
    const phone = typeof a.phone_whatsapp === 'string' ? a.phone_whatsapp : '';
    const name = typeof a.full_name === 'string' ? a.full_name : 'Student';
    const usageDate = typeof a.usage_date === 'string' ? a.usage_date : '';
    const bettingHrs = Number(a.betting_hours || 0);
    const totalHrs = Number(a.total_hours || 0);
    const subject = `HA DigitalWell Wellbeing Check-In (${usageDate})`;
    const body = [
      `Hi ${name},`,
      '',
      `This is a supportive check-in from HA DigitalWell regarding your logged activity on ${usageDate}.`,
      `Betting / real-money gaming apps logged: ${bettingHrs.toFixed(1)}h (Total screen time: ${totalHrs.toFixed(1)}h).`,
      '',
      `If you are finding it hard to step back from betting or real-money gaming apps, consider setting a strict daily limit or speaking with a campus counselor, trusted friend, or family member.`,
      '',
      `— HA DigitalWell Student Support`,
    ].join('\n');

    return {
      ...a,
      reportMailtoUrl: email ? buildMailtoUrl(email, subject, body) : undefined,
      reportWhatsAppUrl: phone ? buildWhatsAppUrl(phone, body) : null,
    };
  });

  const notificationLogs = db
    .prepare(
      `SELECT n.*, u.full_name, u.email
       FROM notification_logs n
       JOIN users u ON u.id = n.user_id
       ORDER BY n.created_at DESC LIMIT 40`
    )
    .all();

  const paymentOrders = db
    .prepare(
      `SELECT o.*, u.full_name, u.email, u.college_name, u.phone_whatsapp
       FROM payment_orders o
       JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC LIMIT 60`
    )
    .all() as unknown as Array<Record<string, unknown>>;

  const pendingOrdersCount = paymentOrders.filter(
    (o) => o.status === 'pending' || o.status === 'submitted'
  ).length;
  const approvedRevenueInr = paymentOrders
    .filter((o) => o.status === 'approved')
    .reduce((sum, o) => sum + Number(o.amount_inr || 0), 0);
  const paidUsersCount = studentRows.filter(
    (s) => s.role !== 'admin' && (s.effective_plan_tier === 'premium' || s.effective_plan_tier === 'gold')
  ).length;
  const queuedNotificationsCount = (
    db.prepare("SELECT COUNT(*) as c FROM notification_logs WHERE status IN ('queued', 'ready')").get() as {
      c: number;
    }
  ).c;

  const activeTodayCount = studentRows.filter(
    (s) => s.latestRecord?.usage_date === today || (s.last_login_at && s.last_login_at.startsWith(today))
  ).length;
  const openBettingAlertsCount = studentRows.reduce((s, r) => s + r.openAlertCount, 0);

  res.json({
    stats: {
      totalUsers: studentRows.length,
      activeTodayCount,
      openBettingAlertsCount,
      totalLogins: (db.prepare('SELECT COUNT(*) as c FROM login_logs').get() as { c: number }).c,
      totalNotificationsSent: (
        db.prepare("SELECT COUNT(*) as c FROM notification_logs WHERE status = 'sent'").get() as { c: number }
      ).c,
      queuedNotificationsCount,
      paidUsersCount,
      pendingOrdersCount,
      approvedRevenueInr,
    },
    categoryTotals: roundedCategoryTotals,
    students: studentRows,
    loginLogs,
    alerts,
    notificationLogs,
    paymentOrders,
    automationSettings: {
      upi_id: getAppSetting(db, 'upi_id', ''),
      merchant_name: getAppSetting(db, 'merchant_name', 'HA DigitalWell'),
      auto_dispatch_on_log: getAppSetting(db, 'auto_dispatch_on_log', '1') === '1',
      auto_dispatch_alerts: getAppSetting(db, 'auto_dispatch_alerts', '1') === '1',
    },
    dispatchCapabilities: getDispatchCapabilities(),
    creatorEmail: getAdminEmail(),
  });
});

app.post('/api/admin/orders/:id/review', requireAuth, requireAdmin, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const admin = req.user!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }

  const action = req.body?.action;
  if (action !== 'approve' && action !== 'reject') {
    res.status(400).json({ error: 'Action must be approve or reject.' });
    return;
  }
  const adminNote = typeof req.body?.admin_note === 'string' ? req.body.admin_note.trim().slice(0, 200) : '';

  const order = db
    .prepare('SELECT * FROM payment_orders WHERE id = ?')
    .get(id) as
    | {
        id: number;
        order_ref: string;
        user_id: number;
        plan_code: 'premium_1m' | 'premium_3m' | 'gold_1y';
        plan_tier: 'premium' | 'gold';
        plan_name: string;
        amount_inr: number;
        duration_days: number;
        status: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Payment order not found.' });
    return;
  }
  if (order.status === 'approved') {
    res.status(400).json({ error: 'This order has already been approved.' });
    return;
  }

  if (action === 'reject') {
    db.prepare(
      `UPDATE payment_orders
       SET status = 'rejected', admin_note = ?, reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(adminNote, admin.id, id);
    res.json({ message: `Order ${order.order_ref} marked as rejected.` });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(order.user_id) as unknown as DbUser | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Student account not found.' });
    return;
  }

  const expiresAt = computeExpiryIso(userRow.plan_expires_at, order.duration_days);

  db.prepare(
    `UPDATE payment_orders
     SET status = 'approved', admin_note = ?, reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`
  ).run(adminNote, admin.id, id);

  db.prepare(
    `UPDATE users SET plan_tier = ?, plan_code = ?, plan_expires_at = ? WHERE id = ?`
  ).run(order.plan_tier, order.plan_code, expiresAt, userRow.id);

  // Automatically dispatch or queue membership activation message
  const caps = getDispatchCapabilities();
  const subject = `HA DigitalWell ${order.plan_name} Activated!`;
  const body = [
    `Hi ${userRow.full_name},`,
    '',
    `Your payment order ${order.order_ref} (₹${order.amount_inr}) has been verified and your ${order.plan_name} is now active until ${expiresAt.slice(0, 10)}.`,
    '',
    `Enjoy automatic daily reports, deep analytics, Focus Studio presets, and safety guardrails inside HA DigitalWell!`,
    '',
    `— HA DigitalWell Team`,
  ].join('\n');

  const emailRes = caps.emailApiReady
    ? await dispatchViaConfiguredProvider('email', userRow.email, subject, body)
    : { delivered: false, mode: 'manual_link' as const, note: 'Queued until RESEND_API_KEY is configured.' };
  db.prepare(
    `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
     VALUES (?, ?, 'email', 'plan_activated', ?, ?, ?, ?, ?)`
  ).run(
    userRow.id,
    admin.id,
    userRow.email,
    subject,
    body,
    emailRes.mode,
    emailRes.delivered ? 'sent' : 'queued'
  );

  if (userRow.phone_whatsapp) {
    const waRes = caps.whatsappApiReady
      ? await dispatchViaConfiguredProvider('whatsapp', userRow.phone_whatsapp, subject, body)
      : { delivered: false, mode: 'manual_link' as const, note: 'Queued until WHATSAPP_TOKEN is configured.' };
    db.prepare(
      `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
       VALUES (?, ?, 'whatsapp', 'plan_activated', ?, ?, ?, ?, ?)`
    ).run(
      userRow.id,
      admin.id,
      userRow.phone_whatsapp,
      subject,
      body,
      waRes.mode,
      waRes.delivered ? 'sent' : 'queued'
    );
  }

  res.json({
    message: `Approved ${order.order_ref}. ${order.plan_name} activated for ${userRow.full_name} until ${expiresAt.slice(0, 10)}.`,
    expiresAt,
  });
}));

app.post('/api/admin/students/:id/plan', requireAuth, requireAdmin, requireCsrf, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }
  const planCode = req.body?.plan_code;
  if (!isValidPlanCode(planCode)) {
    res.status(400).json({ error: 'Invalid plan code.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Student account not found.' });
    return;
  }

  const def = PLAN_CATALOG[planCode];
  const expiresAt = def.durationDays > 0 ? computeExpiryIso(null, def.durationDays) : null;
  db.prepare('UPDATE users SET plan_tier = ?, plan_code = ?, plan_expires_at = ? WHERE id = ?').run(
    def.tier,
    def.code,
    expiresAt,
    id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
  res.json({
    student: toSafeUser(updated),
    message: `${userRow.full_name} updated to ${def.name}${expiresAt ? ` until ${expiresAt.slice(0, 10)}` : ''}.`,
  });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, requireCsrf, (req: AuthedRequest, res) => {
  if (typeof req.body?.upi_id === 'string') {
    const upi = req.body.upi_id.trim().slice(0, 80);
    if (upi && !/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(upi)) {
      res.status(400).json({ error: 'Please enter a valid UPI ID (example: yourname@okaxis).' });
      return;
    }
    setAppSetting(db, 'upi_id', upi);
  }
  if (typeof req.body?.merchant_name === 'string') {
    const name = req.body.merchant_name.trim().slice(0, 60) || 'HA DigitalWell';
    setAppSetting(db, 'merchant_name', name);
  }
  if (req.body?.auto_dispatch_on_log !== undefined) {
    setAppSetting(db, 'auto_dispatch_on_log', req.body.auto_dispatch_on_log ? '1' : '0');
  }
  if (req.body?.auto_dispatch_alerts !== undefined) {
    setAppSetting(db, 'auto_dispatch_alerts', req.body.auto_dispatch_alerts ? '1' : '0');
  }

  res.json({
    automationSettings: {
      upi_id: getAppSetting(db, 'upi_id', ''),
      merchant_name: getAppSetting(db, 'merchant_name', 'HA DigitalWell'),
      auto_dispatch_on_log: getAppSetting(db, 'auto_dispatch_on_log', '1') === '1',
      auto_dispatch_alerts: getAppSetting(db, 'auto_dispatch_alerts', '1') === '1',
    },
    message: 'Automation & payment settings saved.',
  });
});

app.post('/api/admin/dispatch-queued', requireAuth, requireAdmin, requireCsrf, asyncHandler(async (_req: AuthedRequest, res) => {
  const caps = getDispatchCapabilities();
  const queued = db
    .prepare("SELECT * FROM notification_logs WHERE status IN ('queued', 'ready') ORDER BY created_at ASC LIMIT 40")
    .all() as Array<{
      id: number;
      channel: 'email' | 'whatsapp';
      recipient: string;
      subject: string;
      message_body: string;
    }>;

  if (queued.length === 0) {
    res.json({ processed: 0, sentCount: 0, remainingCount: 0, message: 'No queued messages waiting to send.' });
    return;
  }

  let sentCount = 0;
  for (const item of queued) {
    if (item.channel === 'email' && !caps.emailApiReady) continue;
    if (item.channel === 'whatsapp' && !caps.whatsappApiReady) continue;
    const outcome = await dispatchViaConfiguredProvider(
      item.channel,
      item.recipient,
      item.subject || 'HA DigitalWell Update',
      item.message_body
    );
    if (outcome.delivered) {
      sentCount += 1;
      db.prepare("UPDATE notification_logs SET status = 'sent', delivery_mode = 'webhook_api' WHERE id = ?").run(
        item.id
      );
    }
  }

  const remainingCount = (
    db.prepare("SELECT COUNT(*) as c FROM notification_logs WHERE status IN ('queued', 'ready')").get() as {
      c: number;
    }
  ).c;

  res.json({
    processed: queued.length,
    sentCount,
    remainingCount,
    message:
      sentCount > 0
        ? `Sent ${sentCount} queued messages automatically.`
        : !caps.emailApiReady && !caps.whatsappApiReady
        ? 'No live Email or WhatsApp API keys configured yet. Add Secrets to activate automatic background delivery.'
        : 'Checked queue; no messages could be delivered with current provider credentials.',
  });
}));

app.post('/api/admin/test-message', requireAuth, requireAdmin, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const admin = req.user!;
  const channel: 'email' | 'whatsapp' = req.body?.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const recipientInput = typeof req.body?.recipient === 'string' ? req.body.recipient.trim() : '';
  const recipient = recipientInput || (channel === 'whatsapp' ? admin.phone_whatsapp : admin.email);

  if (!recipient) {
    res.status(400).json({ error: `Please enter a target ${channel === 'whatsapp' ? 'WhatsApp number' : 'email address'}.` });
    return;
  }

  const subject = 'HA DigitalWell Auto-Delivery Test';
  const body = `Hi ${admin.full_name},\n\nThis test confirms HA DigitalWell automatic ${channel} delivery is working.\n\n— HA DigitalWell`;
  const result = await dispatchViaConfiguredProvider(channel, recipient, subject, body);

  db.prepare(
    `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
     VALUES (?, ?, ?, 'test_message', ?, ?, ?, ?, ?)`
  ).run(
    admin.id,
    admin.id,
    channel,
    recipient,
    subject,
    body,
    result.mode,
    result.delivered ? 'sent' : 'ready'
  );

  res.json({
    delivered: result.delivered,
    mode: result.mode,
    note: result.note,
  });
}));

app.get('/api/admin/students/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Student account not found.' });
    return;
  }

  const records = db
    .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
    .all(id) as unknown as UsageRecord[];

  const appLogs = db
    .prepare('SELECT * FROM app_usage_logs WHERE user_id = ? ORDER BY usage_date DESC, hours DESC')
    .all(id) as unknown as AppUsageLog[];

  const alerts = db
    .prepare('SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(id);

  const loginLogs = db
    .prepare('SELECT * FROM login_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(id);

  const notificationLogs = db
    .prepare(
      `SELECT id, user_id, channel, kind, recipient, subject, delivery_mode, status, created_at
       FROM notification_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .all(id);

  res.json({
    student: toSafeUser(userRow),
    records,
    appLogs,
    alerts,
    loginLogs,
    notificationLogs,
  });
});

app.post('/api/admin/alerts/:id/resolve', requireAuth, requireAdmin, requireCsrf, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid alert ID.' });
    return;
  }
  const upd = db.prepare("UPDATE alerts SET status = 'resolved' WHERE id = ?").run(id);
  if (upd.changes === 0) {
    res.status(404).json({ error: 'Alert not found.' });
    return;
  }
  res.json({ message: 'Alert marked as resolved.' });
});

app.post('/api/admin/send-report', requireAuth, requireAdmin, requireCsrf, asyncHandler(async (req: AuthedRequest, res) => {
  const admin = req.user!;
  const channel: 'email' | 'whatsapp' = req.body?.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const sendAll = Boolean(req.body?.sendAll);
  const kind: 'screen_time_report' | 'betting_alert' =
    req.body?.kind === 'betting_alert' ? 'betting_alert' : 'screen_time_report';

  const targetUsers = sendAll
    ? (db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as DbUser[])
    : (() => {
        const uid = Number(req.body?.userId);
        if (!Number.isInteger(uid) || uid <= 0) return [];
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as unknown as DbUser | undefined;
        return row ? [row] : [];
      })();

  if (targetUsers.length === 0) {
    res.status(404).json({ error: 'No matching student account found.' });
    return;
  }

  const results = [];
  for (const row of targetUsers) {
    const student = toSafeUser(row);
    if (channel === 'whatsapp' && !student.phone_whatsapp) {
      results.push({
        userId: student.id,
        name: student.full_name,
        delivered: false,
        mode: 'manual_link',
        note: 'No WhatsApp number provided by student.',
        mailtoUrl: null,
        whatsappUrl: null,
      });
      continue;
    }

    const records = db
      .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC LIMIT 7')
      .all(student.id) as unknown as UsageRecord[];
    const latest = records[0] ?? null;
    const appLogs = latest
      ? (db
          .prepare('SELECT * FROM app_usage_logs WHERE usage_record_id = ? AND user_id = ? ORDER BY hours DESC')
          .all(latest.id, student.id) as unknown as AppUsageLog[])
      : [];
    const score = computeWellbeingScore(records, student.daily_goal).score;
    const isBettingAlert = kind === 'betting_alert' || Boolean(latest && (latest.betting_apps || 0) > 0);
    const formatted = formatReportMessage(student, latest, appLogs, score, isBettingAlert);

    const recipient = channel === 'whatsapp' ? student.phone_whatsapp : student.email;
    const dispatch = await dispatchViaConfiguredProvider(channel, recipient, formatted.subject, formatted.body);

    db.prepare(
      `INSERT INTO notification_logs (user_id, sent_by_user_id, channel, kind, recipient, subject, message_body, delivery_mode, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      student.id,
      admin.id,
      channel,
      kind,
      recipient,
      formatted.subject,
      formatted.body,
      dispatch.mode,
      dispatch.delivered ? 'sent' : 'ready'
    );

    results.push({
      userId: student.id,
      name: student.full_name,
      delivered: dispatch.delivered,
      mode: dispatch.mode,
      note: dispatch.note,
      mailtoUrl: buildMailtoUrl(student.email, formatted.subject, formatted.body),
      whatsappUrl: student.phone_whatsapp ? buildWhatsAppUrl(student.phone_whatsapp, formatted.body) : null,
    });
  }

  res.json({
    results,
    sentCount: results.filter((r) => r.delivered).length,
    preparedCount: results.length,
  });
}));

app.get('/api/admin/export', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as DbUser[];
  const rows = users.map((u) => {
    const records = db
      .prepare('SELECT * FROM usage_records WHERE user_id = ? ORDER BY usage_date DESC')
      .all(u.id) as unknown as UsageRecord[];
    const latest = records[0];
    const totalBetting = Math.round(records.reduce((s, r) => s + (r.betting_apps || 0), 0) * 10) / 10;
    const score = computeWellbeingScore(records, u.daily_goal).score;
    return {
      full_name: u.full_name,
      email: u.email,
      whatsapp: u.phone_whatsapp || '',
      college_name: u.college_name,
      city: u.city || '',
      state: u.state || '',
      last_login_at: u.last_login_at || '',
      days_logged: records.length,
      latest_date: latest?.usage_date || '',
      latest_total_hours: latest?.total_hours ?? 0,
      total_betting_hours: totalBetting,
      wellbeing_score: score ?? '',
    };
  });

  if (format === 'csv') {
    const headers = [
      'full_name',
      'email',
      'whatsapp',
      'college_name',
      'city',
      'state',
      'last_login_at',
      'days_logged',
      'latest_date',
      'latest_total_hours',
      'total_betting_hours',
      'wellbeing_score',
    ];
    const csv = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => csvCell(r[h as keyof typeof r])).join(',')),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-all-students.csv"');
    res.send(csv.join('\n'));
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-all-students.json"');
  res.send(JSON.stringify({ exported_at: new Date().toISOString(), students: rows }, null, 2));
});

app.get('/api/admin/export-logins', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const format = req.query.format === 'json' ? 'json' : 'csv';
  const rows = db
    .prepare(
      `SELECT id, user_id, event_type, full_name, email, college_name, location, device_type, browser_os, source_link, created_at
       FROM login_logs
       ORDER BY created_at DESC`
    )
    .all() as Array<{
    id: number;
    user_id: number;
    event_type: string;
    full_name: string;
    email: string;
    college_name: string;
    location: string;
    device_type: string;
    browser_os: string;
    source_link: string;
    created_at: string;
  }>;

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-logins.json"');
    res.send(JSON.stringify({ exported_at: new Date().toISOString(), logins: rows }, null, 2));
    return;
  }

  const headers = [
    'id',
    'user_id',
    'event_type',
    'full_name',
    'email',
    'college_name',
    'location',
    'device_type',
    'browser_os',
    'source_link',
    'created_at',
  ];
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => csvCell(r[h as keyof typeof r])).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ha-digitalwell-logins.csv"');
  res.send(csv.join('\n'));
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[server error]', err.message);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path.sep}index.html`)) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build output missing. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`HA DigitalWell running on http://127.0.0.1:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[shutdown] Received ${signal}, closing server...`);
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason instanceof Error ? reason.message : reason);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
