import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, ArrowLeft, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, CATEGORY_META, apiRequest, formatHours, getTodayLocalIso } from '../lib/api';
import type { AppUsageLog, UsageRecord } from '../types';

interface UsageFormPageProps {
  editId?: number;
}

const FIELDS = [
  { key: 'social_media', label: 'Social media hours', hint: 'Instagram, TikTok, YouTube Shorts, X, etc.' },
  { key: 'gaming', label: 'Gaming hours', hint: 'Mobile, console, or PC games (non-betting)' },
  { key: 'betting_apps', label: 'Betting / real-money apps', hint: 'Fantasy sports, rummy, casino, betting apps' },
  { key: 'education', label: 'Education hours', hint: 'Lectures, study apps, coding, research, reading' },
  { key: 'entertainment', label: 'Entertainment hours', hint: 'Streaming movies, shows, music videos' },
  { key: 'communication', label: 'Communication hours', hint: 'Messaging, calls, study group chats, email' },
  { key: 'other', label: 'Other usage hours', hint: 'Utilities, maps, banking, browsing' },
] as const;

type CategoryKey = (typeof FIELDS)[number]['key'];

interface AppRowDraft {
  id: number;
  app_name: string;
  category: CategoryKey;
  hours: string;
}

const BETTING_KEYWORDS = [
  'dream11', 'my11circle', 'mpl', 'winzo', 'zupee', 'rummy', 'poker', 'adda52',
  '1xbet', 'betway', 'parimatch', 'stake', 'bet365', 'fairplay', 'lotus365',
  'teen patti', 'aviator', 'fantasy', 'betting', 'casino', 'gambl',
];

function guessCategoryFromAppName(name: string): CategoryKey {
  const n = name.toLowerCase();
  if (BETTING_KEYWORDS.some((k) => n.includes(k))) return 'betting_apps';
  if (/instagram|tiktok|snapchat|twitter|facebook|reddit|threads|shorts/.test(n)) return 'social_media';
  if (/bgmi|pubg|valorant|cod|free fire|minecraft|clash|roblox|chess|steam/.test(n)) return 'gaming';
  if (/youtube|netflix|hotstar|prime|spotify|cinema|disney|twitch|jio/.test(n)) return 'entertainment';
  if (/whatsapp|telegram|gmail|outlook|zoom|meet|slack|discord|phone|messages/.test(n)) return 'communication';
  if (/code|vscode|coursera|udemy|khan|notion|docs|pdf|chatgpt|canvas|moodle|nptel|leetcode|github/.test(n)) return 'education';
  return 'other';
}

export function UsageFormPage({ editId }: UsageFormPageProps) {
  const { user, navigate } = useApp();
  const { notify, confirm } = useFeedback();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [usageDate, setUsageDate] = useState(getTodayLocalIso());
  const [values, setValues] = useState<Record<CategoryKey, string>>({
    social_media: '0',
    gaming: '0',
    betting_apps: '0',
    education: '0',
    entertainment: '0',
    communication: '0',
    other: '0',
  });
  const [appRows, setAppRows] = useState<AppRowDraft[]>([]);
  const [existingForDate, setExistingForDate] = useState<UsageRecord | null>(null);
  const [loading, setLoading] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ record: UsageRecord; appLogs: AppUsageLog[] }>(`/api/usage/${editId}`);
        if (!active) return;
        const r = res.record;
        setUsageDate(r.usage_date);
        setValues({
          social_media: String(r.social_media),
          gaming: String(r.gaming),
          betting_apps: String(r.betting_apps || 0),
          education: String(r.education),
          entertainment: String(r.entertainment),
          communication: String(r.communication),
          other: String(r.other),
        });
        setAppRows(
          (res.appLogs || []).map((log, i) => ({
            id: Date.now() + i,
            app_name: log.app_name,
            category: (log.category as CategoryKey) || 'other',
            hours: String(log.hours),
          }))
        );
      } catch (err) {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load record.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [editId]);

  useEffect(() => {
    if (editId || !usageDate || !/^\d{4}-\d{2}-\d{2}$/.test(usageDate)) {
      setExistingForDate(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ record: UsageRecord | null; appLogs: AppUsageLog[] }>(
          `/api/usage/by-date/${usageDate}`
        );
        if (active) setExistingForDate(res.record);
      } catch {
        if (active) setExistingForDate(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [editId, usageDate]);

  const numericTotal = FIELDS.reduce((sum, f) => {
    const n = Number(values[f.key]);
    return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0);
  const roundedTotal = Math.round(numericTotal * 100) / 100;
  const dailyGoal = user?.daily_goal ?? 4;
  const bettingHoursNum = Number(values.betting_apps || 0);
  const overDayLimit = roundedTotal > 24;
  const overGoal = roundedTotal > dailyGoal;

  const syncTotalsFromAppRows = (nextRows: AppRowDraft[]) => {
    const sums: Record<CategoryKey, number> = {
      social_media: 0,
      gaming: 0,
      betting_apps: 0,
      education: 0,
      entertainment: 0,
      communication: 0,
      other: 0,
    };
    for (const r of nextRows) {
      const h = Number(r.hours);
      if (Number.isFinite(h) && h > 0) {
        sums[r.category] += h;
      }
    }
    setValues({
      social_media: String(Math.round(sums.social_media * 100) / 100),
      gaming: String(Math.round(sums.gaming * 100) / 100),
      betting_apps: String(Math.round(sums.betting_apps * 100) / 100),
      education: String(Math.round(sums.education * 100) / 100),
      entertainment: String(Math.round(sums.entertainment * 100) / 100),
      communication: String(Math.round(sums.communication * 100) / 100),
      other: String(Math.round(sums.other * 100) / 100),
    });
  };

  const addAppRow = () => {
    setAppRows((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), app_name: '', category: 'social_media', hours: '0.5' },
    ]);
  };

  const updateAppRow = (id: number, patch: Partial<AppRowDraft>) => {
    setAppRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const merged = { ...row, ...patch };
        if (patch.app_name !== undefined && !patch.category) {
          merged.category = guessCategoryFromAppName(patch.app_name);
        }
        return merged;
      })
    );
  };

  const handleCsvImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const parsed: AppRowDraft[] = [];
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        if (cols.length < 2) continue;
        if (i === 0 && /app|name/i.test(cols[0])) continue;
        const appName = cols[0];
        const rawHours = Number(cols[1]);
        if (!appName || !Number.isFinite(rawHours) || rawHours <= 0) continue;
        // Support minutes if user enters values > 12 (heuristic with clear notice)
        const hoursVal = rawHours > 12 ? Math.round((rawHours / 60) * 100) / 100 : rawHours;
        parsed.push({
          id: Date.now() + i,
          app_name: appName.slice(0, 60),
          category: guessCategoryFromAppName(appName),
          hours: String(hoursVal),
        });
      }
      if (parsed.length === 0) {
        notify('Could not find valid "App Name, Hours" rows in that CSV file.', 'error');
        return;
      }
      setAppRows(parsed);
      syncTotalsFromAppRows(parsed);
      notify(`Imported ${parsed.length} apps and filled category totals.`, 'success');
    } catch {
      notify('Unable to read the CSV file.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const loadExistingIntoForm = () => {
    if (!existingForDate) return;
    setValues({
      social_media: String(existingForDate.social_media),
      gaming: String(existingForDate.gaming),
      betting_apps: String(existingForDate.betting_apps || 0),
      education: String(existingForDate.education),
      entertainment: String(existingForDate.entertainment),
      communication: String(existingForDate.communication),
      other: String(existingForDate.other),
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (overDayLimit) {
      setError('Total screen time cannot exceed 24 hours in a single day.');
      return;
    }

    const payload = {
      usage_date: usageDate,
      social_media: Number(values.social_media || 0),
      gaming: Number(values.gaming || 0),
      betting_apps: Number(values.betting_apps || 0),
      education: Number(values.education || 0),
      entertainment: Number(values.entertainment || 0),
      communication: Number(values.communication || 0),
      other: Number(values.other || 0),
      app_logs: appRows
        .filter((r) => r.app_name.trim() && Number(r.hours) > 0)
        .map((r) => ({
          app_name: r.app_name.trim(),
          category: r.category,
          hours: Number(r.hours),
          is_betting_app: r.category === 'betting_apps',
        })),
    };

    for (const f of FIELDS) {
      const val = payload[f.key];
      if (!Number.isFinite(val) || val < 0) {
        setError(`${f.label} must be zero or a positive number.`);
        return;
      }
    }

    setSaving(true);
    try {
      let result: { message: string; autoAlertSent?: boolean; alertsTriggered?: Array<{ title: string }> };
      if (editId) {
        result = await apiRequest(`/api/usage/${editId}`, {
          method: 'PUT',
          body: payload,
        });
      } else {
        let overwrite = false;
        if (existingForDate) {
          const ok = await confirm({
            title: `Update record for ${usageDate}?`,
            description: `You already logged ${formatHours(existingForDate.total_hours)} on ${usageDate}. Replace it with ${formatHours(roundedTotal)}?`,
            confirmLabel: 'Update Record',
          });
          if (!ok) {
            setSaving(false);
            return;
          }
          overwrite = true;
        }
        result = await apiRequest('/api/usage', {
          method: 'POST',
          body: { ...payload, overwrite },
        });
      }

      if (result.alertsTriggered && result.alertsTriggered.length > 0) {
        notify(
          result.autoAlertSent
            ? 'Saved. Betting-app alert logged and sent automatically.'
            : 'Saved. Betting-app risk alert recorded for review and Email/WhatsApp follow-up.',
          'info'
        );
      } else {
        notify(result.message, 'success');
      }
      navigate(editId ? '/history' : '/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save usage record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      sectionLabel="Tracking"
      title={editId ? 'Edit Screen-Time Entry' : 'Log Screen Time'}
      headerAction={
        <button
          type="button"
          onClick={() => navigate(editId ? '/history' : '/dashboard')}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
      }
    >
      <div className="max-w-3xl space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Browsers cannot secretly read phone screen time. Log hours manually below or import a <span className="font-mono">App, Hours</span> CSV export from your device.
          </p>
          <div className="shrink-0">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
          </div>
        </div>

        {loading ? (
          <div className="h-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6"
          >
            {error && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="w-full sm:max-w-xs">
                <label htmlFor="usage-date" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Date
                </label>
                <input
                  id="usage-date"
                  type="date"
                  required
                  max={getTodayLocalIso()}
                  value={usageDate}
                  onChange={(e) => setUsageDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="sm:text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Calculated Total</p>
                <p
                  className={`font-[var(--font-mono)] text-3xl font-semibold tabular-nums ${
                    overDayLimit || overGoal
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatHours(roundedTotal)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {overDayLimit
                    ? 'Exceeds 24h daily limit'
                    : overGoal
                    ? `${formatHours(roundedTotal - dailyGoal)} above ${formatHours(dailyGoal)} goal`
                    : `${formatHours(dailyGoal - roundedTotal)} remaining under ${formatHours(dailyGoal)} goal`}
                </p>
              </div>
            </div>

            {!editId && existingForDate && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  You already saved <span className="font-mono font-semibold">{formatHours(existingForDate.total_hours)}</span> for {usageDate}. Submitting will update that record.
                </p>
                <button
                  type="button"
                  onClick={loadExistingIntoForm}
                  className="text-xs font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-2 whitespace-nowrap shrink-0"
                >
                  Load existing values
                </button>
              </div>
            )}

            {bettingHoursNum > 0 && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <p className="text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                  Betting or real-money gaming time detected ({formatHours(bettingHoursNum)}). Saving will automatically create a supportive wellbeing alert for review and prepare an Email/WhatsApp reminder.
                </p>
              </div>
            )}

            {/* Per-app breakdown logger */}
            <div className="space-y-3 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Per-App Breakdown (optional)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Include exact apps so WhatsApp and Email reports show time spent in each app.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {appRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => syncTotalsFromAppRows(appRows)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-cyan-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                    >
                      Calculate Category Totals
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addAppRow}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add App
                  </button>
                </div>
              </div>

              {appRows.length > 0 && (
                <div className="space-y-2.5">
                  {appRows.map((row) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.app_name}
                        onChange={(e) => updateAppRow(row.id, { app_name: e.target.value })}
                        placeholder="App name (e.g. Instagram, Dream11)"
                        className="col-span-5 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <select
                        value={row.category}
                        onChange={(e) =>
                          updateAppRow(row.id, { category: e.target.value as CategoryKey })
                        }
                        className="col-span-4 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {CATEGORY_META[f.key].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="24"
                        value={row.hours}
                        onChange={(e) => updateAppRow(row.id, { hours: e.target.value })}
                        className="col-span-2 px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setAppRows((prev) => prev.filter((r) => r.id !== row.id))}
                        aria-label="Remove app row"
                        className="col-span-1 flex justify-center p-2 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              {FIELDS.map((field) => {
                const meta = CATEGORY_META[field.key];
                return (
                  <div key={field.key}>
                    <label
                      htmlFor={`field-${field.key}`}
                      className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      <span>{field.label}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                    </label>
                    <input
                      id={`field-${field.key}`}
                      type="number"
                      step="0.1"
                      min="0"
                      max="24"
                      required
                      value={values[field.key]}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 font-mono text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{field.hint}</p>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate(editId ? '/history' : '/dashboard')}
                className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || overDayLimit}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editId ? 'Save Changes' : 'Save Entry'}
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardShell>
  );
}
