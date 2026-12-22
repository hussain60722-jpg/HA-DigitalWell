let memoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return memoryCsrfToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    'X-Requested-With': 'HA-DigitalWell',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && memoryCsrfToken) {
    headers['X-CSRF-Token'] = memoryCsrfToken;
  }

  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  let data: Record<string, unknown> = {};
  if (contentType.includes('application/json')) {
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const message =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatFullDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatHours(hours: number): string {
  const val = Math.round(hours * 10) / 10;
  return `${val.toFixed(1)}h`;
}

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CATEGORY_META = {
  education: { label: 'Education', color: '#10B981', softBg: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  social_media: { label: 'Social Media', color: '#EC4899', softBg: 'bg-pink-500/10 text-pink-700 dark:text-pink-300' },
  gaming: { label: 'Gaming', color: '#8B5CF6', softBg: 'bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  betting_apps: { label: 'Betting Apps', color: '#DC2626', softBg: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  entertainment: { label: 'Entertainment', color: '#3B82F6', softBg: 'bg-blue-500/10 text-blue-700 dark:text-blue-300' },
  communication: { label: 'Communication', color: '#06B6D4', softBg: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
  other: { label: 'Other', color: '#64748B', softBg: 'bg-slate-500/10 text-slate-700 dark:text-slate-300' },
} as const;
