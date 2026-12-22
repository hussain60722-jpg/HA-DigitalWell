import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest, formatHours } from '../lib/api';
import type { User } from '../types';

export function SettingsPage() {
  const { user, theme, setTheme, refreshUser, navigate, logout } = useApp();
  const { notify, confirm } = useFeedback();

  const [dailyGoal, setDailyGoal] = useState(String(user?.daily_goal ?? 4));
  const [savingGoal, setSavingGoal] = useState(false);
  const [sendingChannel, setSendingChannel] = useState<'email' | 'whatsapp' | null>(null);
  const [reportLinks, setReportLinks] = useState<{ mailtoUrl?: string; whatsappUrl?: string | null; note?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSendMyReport = async (channel: 'email' | 'whatsapp') => {
    setSendingChannel(channel);
    try {
      const res = await apiRequest<{
        delivered: boolean;
        note: string;
        mailtoUrl: string;
        whatsappUrl: string | null;
      }>('/api/reports/send', { method: 'POST', body: { channel } });
      setReportLinks({ mailtoUrl: res.mailtoUrl, whatsappUrl: res.whatsappUrl, note: res.note });
      notify(res.delivered ? `Report sent via ${channel}.` : res.note, res.delivered ? 'success' : 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : `Unable to prepare ${channel} report.`, 'error');
    } finally {
      setSendingChannel(null);
    }
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = Number(dailyGoal);
    if (!Number.isFinite(num) || num < 0.5 || num > 18) {
      setError('Daily screen-time goal must be between 0.5 and 18 hours.');
      return;
    }

    setSavingGoal(true);
    try {
      const res = await apiRequest<{ user: User; message: string }>('/api/settings', {
        method: 'PUT',
        body: { daily_goal: num },
      });
      refreshUser(res.user);
      setDailyGoal(String(res.user.daily_goal));
      notify(`Daily goal updated to ${formatHours(res.user.daily_goal)}.`, 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save daily goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleThemeSelect = async (next: 'light' | 'dark') => {
    await setTheme(next, true);
    notify(`Switched to ${next} theme.`, 'info');
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Sign out now?',
      description: 'You can sign back in anytime to access your saved usage records and goals.',
      confirmLabel: 'Sign Out',
    });
    if (!ok) return;
    await logout();
  };

  return (
    <DashboardShell sectionLabel="Preferences" title="Settings">
      <div className="max-w-3xl space-y-6">
        {/* Daily goal */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Daily Screen-Time Goal
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Used across your dashboard progress bar, wellbeing score calculation, and analytics goal line.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSaveGoal} className="mt-5 flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="w-full sm:max-w-[200px]">
              <label htmlFor="daily-goal" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Target hours per day
              </label>
              <input
                id="daily-goal"
                type="number"
                step="0.5"
                min="0.5"
                max="18"
                required
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
                className="w-full px-3.5 py-2.5 font-mono text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={savingGoal}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {savingGoal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Goal
            </button>
          </form>
        </section>

        {/* Theme switcher */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Appearance Theme
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Your theme preference is saved to your account database so it follows you on sign-in.
          </p>

          <div className="mt-5 grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleThemeSelect('light')}
              className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                theme === 'light'
                  ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-950 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <Sun className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Light Dashboard</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Crisp daylight canvas</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void handleThemeSelect('dark')}
              className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                theme === 'dark'
                  ? 'border-cyan-500 bg-slate-900 text-white'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <Moon className="w-5 h-5 text-cyan-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Dark Dashboard</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Deep navy focus canvas</p>
              </div>
            </button>
          </div>
        </section>

        {/* Send report via Email / WhatsApp */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Send My Screen-Time Report
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Generate and send your latest app-by-app screen-time summary to your Email ({user?.email}) or WhatsApp ({user?.phone_whatsapp ? `+${user.phone_whatsapp}` : 'add number in Profile'}).
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={Boolean(sendingChannel)}
              onClick={() => void handleSendMyReport('email')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {sendingChannel === 'email' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
              Send to My Email
            </button>
            <button
              type="button"
              disabled={Boolean(sendingChannel)}
              onClick={() => void handleSendMyReport('whatsapp')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {sendingChannel === 'whatsapp' ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
              Send to My WhatsApp
            </button>
          </div>

          {reportLinks && (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs">
              <p className="text-slate-600 dark:text-slate-300">{reportLinks.note}</p>
              <div className="flex flex-wrap gap-3">
                {reportLinks.mailtoUrl && (
                  <a href={reportLinks.mailtoUrl} className="font-semibold text-indigo-600 dark:text-cyan-400 underline">
                    Open Email App with Report
                  </a>
                )}
                {reportLinks.whatsappUrl && (
                  <a
                    href={reportLinks.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
                  >
                    Open WhatsApp with Report
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        <MembershipAutomationSection user={user} refreshUser={refreshUser} navigate={navigate} notify={notify} />

        <UsageConsentSection user={user} refreshUser={refreshUser} notify={notify} confirm={confirm} />

        {/* Export personal data */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Export Your Records
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Download a copy of all screen-time records saved under {user?.email}.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href="/api/export?format=csv"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download CSV
            </a>
            <a
              href="/api/export?format=json"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download JSON
            </a>
          </div>
        </section>

        {/* Account actions */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Account & Security
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Update your profile details, college name, or password anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Manage Profile
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

function MembershipAutomationSection({
  user,
  refreshUser,
  navigate,
  notify,
}: {
  user: User | null;
  refreshUser: (u: User) => void;
  navigate: (to: string) => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const isPremium = user?.effective_plan_tier === 'premium' || user?.effective_plan_tier === 'gold';
  const isGold = user?.effective_plan_tier === 'gold';

  const [autoSend, setAutoSend] = useState(user?.auto_send_reports ?? true);
  const [socialLimit, setSocialLimit] = useState(String(user?.social_limit ?? 2));
  const [gamingLimit, setGamingLimit] = useState(String(user?.gaming_limit ?? 1.5));
  const [entLimit, setEntLimit] = useState(String(user?.entertainment_limit ?? 1.5));
  const [bettingLimit, setBettingLimit] = useState(String(user?.betting_limit ?? 0));
  const [mentorName, setMentorName] = useState(user?.mentor_name ?? '');
  const [mentorEmail, setMentorEmail] = useState(user?.mentor_email ?? '');
  const [mentorWa, setMentorWa] = useState(user?.mentor_whatsapp ?? '');
  const [parentAutoAlerts, setParentAutoAlerts] = useState(Boolean(user?.parent_auto_alerts));
  const [parentNotifyMode, setParentNotifyMode] = useState<'alerts_only' | 'daily_and_alerts'>(
    user?.parent_notify_mode === 'daily_and_alerts' ? 'daily_and_alerts' : 'alerts_only'
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: Record<string, unknown> = { auto_send_reports: autoSend };
      if (isPremium) {
        body.social_limit = Number(socialLimit);
        body.gaming_limit = Number(gamingLimit);
        body.entertainment_limit = Number(entLimit);
        body.betting_limit = Number(bettingLimit);
      }
      if (isGold) {
        body.mentor_name = mentorName.trim();
        body.mentor_email = mentorEmail.trim();
        body.mentor_whatsapp = mentorWa.trim();
        body.parent_auto_alerts = parentAutoAlerts;
        body.parent_notify_mode = parentNotifyMode;
      }
      const res = await apiRequest<{ user: User }>('/api/settings', { method: 'PUT', body });
      refreshUser(res.user);
      notify('Automation & safety preferences saved.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Automatic Reports, Limits & Mentor Alerts
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure daily auto-dispatch, per-category safety caps (Premium/Gold), and trusted parent/mentor check-ins (Gold).
          </p>
        </div>
        {!isGold && (
          <button
            type="button"
            onClick={() => navigate('/plans')}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            {isPremium ? 'Upgrade to Gold · ₹999/yr' : 'View Offers · ₹99+'}
          </button>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={autoSend}
            onChange={(e) => setAutoSend(e.target.checked)}
            className="mt-1 w-4 h-4 rounded accent-indigo-600"
          />
          <span>
            <span className="font-medium text-slate-900 dark:text-white">
              Automatically send/queue daily summary after logging usage
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Betting-app safety alerts always queue automatically for consented accounts; daily summaries auto-dispatch for Premium & Gold members when server API keys are configured.
            </span>
          </span>
        </label>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Custom Category Safety Limits (hours / day)
            </h3>
            {!isPremium && (
              <span className="text-[11px] font-medium text-indigo-600 dark:text-cyan-400">
                Premium / Gold Feature
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: 'lim-social', label: 'Social Media', val: socialLimit, set: setSocialLimit },
              { id: 'lim-gaming', label: 'Gaming', val: gamingLimit, set: setGamingLimit },
              { id: 'lim-ent', label: 'Entertainment', val: entLimit, set: setEntLimit },
              { id: 'lim-bet', label: 'Betting Apps', val: bettingLimit, set: setBettingLimit },
            ].map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  {field.label}
                </label>
                <input
                  id={field.id}
                  type="number"
                  min="0"
                  max="12"
                  step="0.5"
                  disabled={!isPremium}
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  className="w-full px-3 py-2 font-mono text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Trusted Parent / Mentor Betting-Alert Contact
            </h3>
            {!isGold && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Gold Annual Exclusive
              </span>
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              disabled={!isGold}
              value={mentorName}
              onChange={(e) => setMentorName(e.target.value)}
              placeholder="Contact Name"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
            />
            <input
              type="email"
              disabled={!isGold}
              value={mentorEmail}
              onChange={(e) => setMentorEmail(e.target.value)}
              placeholder="Parent / Mentor Email"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
            />
            <input
              type="tel"
              disabled={!isGold}
              value={mentorWa}
              onChange={(e) => setMentorWa(e.target.value)}
              placeholder="WhatsApp (e.g. 9876543210)"
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
            />
          </div>

          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isGold}
                checked={parentAutoAlerts}
                onChange={(e) => setParentAutoAlerts(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-amber-500 disabled:opacity-50"
              />
              <span className="text-slate-700 dark:text-slate-300">
                Allow automatic wellbeing summaries & alerts to my parent/family contact (never passwords or private messages).
              </span>
            </label>

            <select
              aria-label="When to notify parent or family"
              disabled={!isGold || !parentAutoAlerts}
              value={parentNotifyMode}
              onChange={(e) =>
                setParentNotifyMode(
                  e.target.value === 'daily_and_alerts' ? 'daily_and_alerts' : 'alerts_only'
                )
              }
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50 shrink-0"
            >
              <option value="alerts_only">Betting & over-goal alerts only</option>
              <option value="daily_and_alerts">Daily summary + all alerts</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Automation Preferences
        </button>
      </form>
    </section>
  );
}

function UsageConsentSection({
  user,
  refreshUser,
  notify,
  confirm,
}: {
  user: User | null;
  refreshUser: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  confirm: (opts: { title: string; description: string; confirmLabel?: string }) => Promise<boolean>;
}) {
  const [granted, setGranted] = useState(Boolean(user?.usage_monitoring_consent));
  const [scope, setScope] = useState<'apps_and_categories' | 'totals_only'>(
    user?.usage_sync_scope === 'totals_only' ? 'totals_only' : 'apps_and_categories'
  );
  const [saving, setSaving] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revokingKey, setRevokingKey] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState<'key' | 'sample' | null>(null);

  const samplePayload = JSON.stringify(
    {
      usage_date: new Date().toISOString().slice(0, 10),
      education: 2.5,
      social_media: 1.0,
      gaming: 0.5,
      entertainment: 1.0,
      communication: 0.5,
      other: 0.5,
      betting_apps: 0,
      ...(scope === 'apps_and_categories'
        ? {
            app_logs: [
              { app_name: 'YouTube', category: 'education', hours: 1.5 },
              { app_name: 'Instagram', category: 'social_media', hours: 1.0 },
            ],
          }
        : {}),
    },
    null,
    2
  );

  const copyText = async (text: string, label: 'key' | 'sample') => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(label);
      notify(label === 'key' ? 'Device sync key copied.' : 'Sample payload copied.', 'success');
      window.setTimeout(() => setCopied((prev) => (prev === label ? null : prev)), 2000);
    } catch {
      notify('Unable to copy automatically — please select and copy the text.', 'error');
    }
  };

  const handleSaveConsent = async (nextGranted: boolean, nextScope: 'apps_and_categories' | 'totals_only') => {
    if (!nextGranted && user?.has_sync_key) {
      const ok = await confirm({
        title: 'Revoke usage sync permission?',
        description:
          'Turning off permission will immediately disable your active device sync key so no external app can upload usage totals.',
        confirmLabel: 'Revoke Access',
      });
      if (!ok) return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ user: User; message: string }>('/api/consent', {
        method: 'PUT',
        body: { granted: nextGranted, scope: nextScope },
      });
      refreshUser(res.user);
      setGranted(res.user.usage_monitoring_consent);
      setScope(res.user.usage_sync_scope);
      if (!res.user.usage_monitoring_consent) setFreshKey(null);
      notify(res.message, nextGranted ? 'success' : 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update permission.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateKey = async () => {
    setCreatingKey(true);
    try {
      const res = await apiRequest<{ sync_key: string; user: User; message: string }>(
        '/api/consent/sync-key',
        { method: 'POST' }
      );
      refreshUser(res.user);
      setFreshKey(res.sync_key);
      notify(res.message, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to create sync key.', 'error');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async () => {
    const ok = await confirm({
      title: 'Revoke device sync key?',
      description: 'Any connected Android companion app or shortcut using this key will stop syncing immediately.',
      confirmLabel: 'Revoke Key',
    });
    if (!ok) return;
    setRevokingKey(true);
    try {
      const res = await apiRequest<{ user: User; message: string }>('/api/consent/sync-key', {
        method: 'DELETE',
      });
      refreshUser(res.user);
      setFreshKey(null);
      notify(res.message, 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to revoke key.', 'error');
    } finally {
      setRevokingKey(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            App Usage Sync Permission
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explicitly allow a trusted companion app (such as an Android Usage Access app or phone Shortcut) to send daily screen-time totals to your account.
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">Allowed only with your permission</p>
          <p className="mt-1 text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
            Daily app names, category durations (hours/minutes), and wellbeing risk totals you approve below.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
          <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span>Never collected or visible</span>
          </p>
          <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
            Passwords, OTPs, keystrokes, private messages, photos, browsing history, or live screen contents.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
        <strong>Browser limitation:</strong> Websites in Chrome or Safari cannot read other apps&apos; screen time directly. Automatic collection requires a native Android companion app with Android <em>Usage Access</em> (<span className="font-mono">UsageStatsManager</span>) permission or a user-run phone shortcut sending totals to <span className="font-mono">/api/sync/usage</span>.
      </div>

      <div className="space-y-4 pt-1">
        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={granted}
            disabled={saving}
            onChange={(e) => {
              const next = e.target.checked;
              setGranted(next);
              void handleSaveConsent(next, scope);
            }}
            className="mt-1 w-4 h-4 rounded accent-indigo-600"
          />
          <span>
            <span className="font-medium text-slate-900 dark:text-white">
              I give permission to sync my screen-time usage totals
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              You can turn this off anytime to instantly revoke device access.
              {user?.usage_consent_updated_at
                ? ` Last updated ${new Date(user.usage_consent_updated_at).toLocaleString()}.`
                : ''}
            </span>
          </span>
        </label>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label htmlFor="sync-scope" className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            Data scope allowed:
          </label>
          <select
            id="sync-scope"
            value={scope}
            disabled={saving}
            onChange={(e) => {
              const nextScope = e.target.value === 'totals_only' ? 'totals_only' : 'apps_and_categories';
              setScope(nextScope);
              if (granted) void handleSaveConsent(true, nextScope);
            }}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="apps_and_categories">App names & category totals (recommended)</option>
            <option value="totals_only">Category totals only (hide individual app names)</option>
          </select>
        </div>
      </div>

      {granted && (
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                <span>Device Sync Key</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {user?.has_sync_key
                  ? 'A sync key is currently active (stored securely as a hash).'
                  : 'Generate a key to connect an Android Usage Access companion app or shortcut.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={creatingKey}
                onClick={() => void handleCreateKey()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap"
              >
                {creatingKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                <span>{user?.has_sync_key ? 'Rotate Key' : 'Generate Sync Key'}</span>
              </button>
              {user?.has_sync_key && (
                <button
                  type="button"
                  disabled={revokingKey}
                  onClick={() => void handleRevokeKey()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revoke</span>
                </button>
              )}
            </div>
          </div>

          {freshKey && (
            <div className="rounded-xl border border-indigo-200 dark:border-cyan-900/70 bg-indigo-50/70 dark:bg-slate-950 p-4 space-y-2">
              <p className="text-xs font-semibold text-indigo-900 dark:text-cyan-300">
                Copy your new sync key now (shown once only):
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={freshKey}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => void copyText(freshKey, 'key')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 whitespace-nowrap"
                >
                  {copied === 'key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied === 'key' ? 'Copied' : 'Copy Key'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Companion payload (<span className="font-mono">POST /api/sync/usage</span> with Bearer key)
              </p>
              <button
                type="button"
                onClick={() => void copyText(samplePayload, 'sample')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                {copied === 'sample' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied === 'sample' ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>
            <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto leading-relaxed">
              {samplePayload}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
