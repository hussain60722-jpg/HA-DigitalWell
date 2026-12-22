import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Crown,
  Lock,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest, formatHours } from '../lib/api';
import type { CertificatePayload, FocusPayload } from '../types';

const TIMER_PRESETS = [
  { minutes: 25, label: '25m Focus', tier: 'free' as const },
  { minutes: 50, label: '50m Deep Work', tier: 'premium' as const },
  { minutes: 90, label: '90m Exam Sprint', tier: 'premium' as const },
];

export function FocusStudioPage() {
  const { navigate } = useApp();
  const { notify } = useFeedback();

  const [focus, setFocus] = useState<FocusPayload | null>(null);
  const [cert, setCert] = useState<CertificatePayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [subject, setSubject] = useState('Exam Revision');
  const [selectedMins, setSelectedMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [savingSession, setSavingSession] = useState(false);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    try {
      const [focusRes, certRes] = await Promise.all([
        apiRequest<FocusPayload>('/api/focus'),
        apiRequest<CertificatePayload>('/api/certificate'),
      ]);
      setFocus(focusRes);
      setCert(certRes);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load Focus Studio.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  const handleCompleteSession = useCallback(
    async (mins: number) => {
      setSavingSession(true);
      try {
        await apiRequest('/api/focus', {
          method: 'POST',
          body: { subject: subject.trim() || 'Focused Study', duration_minutes: mins },
        });
        notify(`Saved ${mins} minute focus session!`, 'success');
        void loadStudio();
      } catch (err) {
        notify(err instanceof ApiError ? err.message : 'Could not save focus session.', 'error');
      } finally {
        setSavingSession(false);
      }
    },
    [loadStudio, notify, subject]
  );

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          void handleCompleteSession(selectedMins);
          return selectedMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [handleCompleteSession, running, selectedMins]);

  const isPremium = focus?.effectiveTier === 'premium' || focus?.effectiveTier === 'gold';

  const selectPreset = (mins: number, tier: 'free' | 'premium') => {
    if (tier === 'premium' && !isPremium) {
      notify('Deep Work (50m) and Exam Sprint (90m) unlock with Premium or Gold.', 'info');
      navigate('/plans');
      return;
    }
    setRunning(false);
    setSelectedMins(mins);
    setSecondsLeft(mins * 60);
  };

  const handleDeleteSession = async (id: number) => {
    try {
      await apiRequest(`/api/focus/${id}`, { method: 'DELETE' });
      notify('Session removed.', 'info');
      void loadStudio();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not delete session.', 'error');
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progressPct = Math.round(((selectedMins * 60 - secondsLeft) / (selectedMins * 60)) * 100);

  const latest = focus?.latestRecord;
  const limitRows = [
    { label: 'Social Media', used: latest?.social_media ?? 0, limit: focus?.limits.social ?? 2, color: 'bg-pink-500' },
    { label: 'Gaming', used: latest?.gaming ?? 0, limit: focus?.limits.gaming ?? 1.5, color: 'bg-violet-500' },
    { label: 'Entertainment', used: latest?.entertainment ?? 0, limit: focus?.limits.entertainment ?? 1.5, color: 'bg-blue-500' },
    { label: 'Betting Apps', used: latest?.betting_apps ?? 0, limit: focus?.limits.betting ?? 0, color: 'bg-rose-600' },
  ];

  return (
    <DashboardShell
      sectionLabel="Tools"
      title="Focus Studio & Certificate"
      headerAction={
        !isPremium ? (
          <button
            type="button"
            onClick={() => navigate('/plans')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Unlock Premium
          </button>
        ) : undefined
      }
    >
      {loading ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          <div className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Pomodoro Focus Timer */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                      Study Focus Timer
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Stay off distracting apps and log completed study sprints.
                    </p>
                  </div>
                  <span className="font-[var(--font-mono)] text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    Today: {focus?.todayMinutes ?? 0}m
                  </span>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {TIMER_PRESETS.map((p) => {
                    const locked = p.tier === 'premium' && !isPremium;
                    const active = selectedMins === p.minutes;
                    return (
                      <button
                        key={p.minutes}
                        type="button"
                        onClick={() => selectPreset(p.minutes, p.tier)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-cyan-500 dark:bg-cyan-950/40 dark:text-cyan-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {locked && <Lock className="w-3 h-3 text-amber-500" />}
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6">
                  <label htmlFor="focus-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Focus topic / subject
                  </label>
                  <input
                    id="focus-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={80}
                    placeholder="e.g., Data Structures, Calculus, Project Work"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="my-7 text-center">
                  <p className="font-[var(--font-mono)] text-6xl font-bold tracking-tight tabular-nums text-slate-950 dark:text-white">
                    {mm}:{ss}
                  </p>
                  <div className="mt-4 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-600 via-blue-500 to-cyan-400 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {running ? 'Pause' : 'Start Focus'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(selectedMins * 60);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset
                </button>
                <button
                  type="button"
                  disabled={savingSession}
                  onClick={() => void handleCompleteSession(selectedMins)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-60"
                >
                  Log {selectedMins}m Done
                </button>
              </div>
            </section>

            {/* Category Safety Limits */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                      Category Safety Limits
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {latest ? `Latest log: ${latest.usage_date}` : 'Log a day to measure against your limits.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(isPremium ? '/settings' : '/plans')}
                    className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    {isPremium ? 'Edit Limits' : 'Upgrade'}
                  </button>
                </div>

                <div className="mt-5 space-y-4">
                  {limitRows.map((row) => {
                    const over = row.used > row.limit;
                    const pct = row.limit > 0 ? Math.min(100, Math.round((row.used / row.limit) * 100)) : row.used > 0 ? 100 : 0;
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{row.label}</span>
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              over ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {formatHours(row.used)} / {formatHours(row.limit)}
                            {over ? ' · Over' : ''}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${over ? 'bg-rose-600' : row.color}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Total Focus Completed</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {focus?.totalMinutes ?? 0} min ({focus?.totalSessions ?? 0} sessions)
                </span>
              </div>
            </section>
          </div>

          {/* Gold Digital Discipline Certificate */}
          {cert && (
            <section
              className={`rounded-2xl border p-6 sm:p-8 ${
                cert.unlocked
                  ? 'border-amber-400/70 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {cert.unlocked ? (
                      <>
                        <Crown className="w-4 h-4 text-amber-400" />
                        <span className="text-amber-300">Gold Digital Discipline Certificate · {cert.certificateId}</span>
                      </>
                    ) : (
                      <>
                        <Award className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                        <span className="text-indigo-600 dark:text-cyan-400">Gold Annual Pass Exclusive (₹999 / Year)</span>
                      </>
                    )}
                  </div>
                  <h2 className={`text-2xl font-bold ${cert.unlocked ? 'text-white' : 'text-slate-950 dark:text-white'}`}>
                    {cert.studentName}
                  </h2>
                  <p className={`text-sm ${cert.unlocked ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'}`}>
                    {cert.collegeName}
                    {cert.location ? ` · ${cert.location}` : ''}
                  </p>
                  <p className={`text-xs pt-2 font-mono tabular-nums ${cert.unlocked ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                    Logged Days: {cert.totalLoggedDays} · Focus Minutes: {cert.totalFocusMinutes}m · Wellbeing Score: {cert.wellbeingScore !== null ? `${cert.wellbeingScore}/100` : 'Pending'} · Issued: {cert.issuedDate}
                  </p>
                </div>

                <div className="shrink-0">
                  {cert.unlocked ? (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4" />
                      Print Certificate
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/plans')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
                    >
                      <Crown className="w-4 h-4" />
                      Upgrade to Gold · ₹999/yr
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Recent Focus Sessions */}
          {focus && focus.sessions.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Recent Focus Sessions
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {focus.sessions.slice(0, 10).map((s) => (
                  <div key={s.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.subject}</p>
                      <p className="font-mono text-slate-500 dark:text-slate-400">{s.completed_date}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-cyan-400">
                        {s.duration_minutes} min
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(s.id)}
                        aria-label={`Delete ${s.subject} session`}
                        className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
