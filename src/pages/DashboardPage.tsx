import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Gamepad2,
  Info,
  MessageSquare,
  Plus,
  Smartphone,
  Target,
  Tv,
  MoreHorizontal,
} from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { DashboardShell } from '../components/DashboardShell';
import { ChartCanvas } from '../components/ChartCanvas';
import { useApp } from '../components/AppContext';
import { CATEGORY_META, apiRequest, formatFullDate, formatHours, formatShortDate } from '../lib/api';
import type { DashboardPayload } from '../types';

export function DashboardPage() {
  const { user, navigate, theme } = useApp();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<DashboardPayload>('/api/dashboard');
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const isDark = theme === 'dark';

  const weeklyChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const series = data?.weeklySeries ?? [];
    const goal = data?.dailyGoal ?? 4;
    return {
      type: 'bar',
      data: {
        labels: series.map((d) => formatShortDate(d.date)),
        datasets: [
          {
            label: 'Total Screen Time (h)',
            data: series.map((d) => d.total),
            backgroundColor: series.map((d) =>
              d.total > goal ? '#EC4899' : d.total > 0 ? '#4F46E5' : isDark ? '#1E293B' : '#E2E8F0'
            ),
            borderRadius: 6,
            maxBarThickness: 38,
          },
          {
            label: 'Education (h)',
            data: series.map((d) => d.education),
            backgroundColor: '#10B981',
            borderRadius: 6,
            maxBarThickness: 38,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              color: isDark ? '#CBD5E1' : '#334155',
              font: { family: 'DM Sans, sans-serif', size: 12 },
            },
          },
          tooltip: {
            backgroundColor: isDark ? '#0F172A' : '#1E293B',
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: isDark ? '#94A3B8' : '#64748B', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(goal + 1, 5),
            grid: { color: isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.06)' },
            ticks: {
              color: isDark ? '#94A3B8' : '#64748B',
              callback: (v) => `${v}h`,
            },
          },
        },
      },
    };
  }, [data, isDark]);

  const progressPct = data
    ? Math.min(100, data.dailyGoal > 0 ? Math.round((data.totalToday / data.dailyGoal) * 100) : 0)
    : 0;
  const overGoal = data ? data.totalToday > data.dailyGoal : false;

  const todayCats = [
    { key: 'education', value: data?.todayRecord?.education ?? 0, icon: BookOpen },
    { key: 'social_media', value: data?.todayRecord?.social_media ?? 0, icon: Smartphone },
    { key: 'gaming', value: data?.todayRecord?.gaming ?? 0, icon: Gamepad2 },
    { key: 'betting_apps', value: data?.todayRecord?.betting_apps ?? 0, icon: AlertTriangle },
    { key: 'entertainment', value: data?.todayRecord?.entertainment ?? 0, icon: Tv },
    { key: 'communication', value: data?.todayRecord?.communication ?? 0, icon: MessageSquare },
    { key: 'other', value: data?.todayRecord?.other ?? 0, icon: MoreHorizontal },
  ] as const;

  return (
    <DashboardShell
      sectionLabel="Workspace"
      title="Dashboard"
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/add-usage')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log Usage</span>
        </button>
      }
    >
      {/* Welcome header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Welcome back, {user?.full_name.split(' ')[0]}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {data ? formatFullDate(data.today) : 'Loading date...'} · {user?.college_name}
            {user?.city || user?.state
              ? ` (${[user.city, user.state].filter(Boolean).join(', ')})`
              : ''}
          </p>
        </div>
        {data && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.totalLoggedDays} logged {data.totalLoggedDays === 1 ? 'day' : 'days'} · Avg{' '}
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {formatHours(data.avgDailyHours)}
            </span>{' '}
            / day
          </p>
        )}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Primary KPI Row */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Screen Time Today
                </span>
                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {formatHours(data.totalToday)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {data.todayRecord ? 'Recorded for today' : 'No entry logged today yet'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Daily Screen-Time Goal
                </span>
                <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {formatHours(data.dailyGoal)}
              </p>
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="mt-1.5 text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline"
              >
                Adjust daily goal
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {overGoal ? 'Over Daily Goal' : 'Remaining Goal'}
                </span>
                {overGoal ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <p
                className={`mt-3 font-[var(--font-mono)] text-3xl font-semibold tabular-nums ${
                  overGoal
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatHours(Math.abs(data.remainingGoal))}
              </p>
              <div className="mt-2.5 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    overGoal ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-600 to-cyan-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Digital Wellbeing Score
                </span>
                <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {data.wellbeing.score !== null ? `${data.wellbeing.score}/100` : '—'}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {data.wellbeing.category}
              </p>
            </div>
          </div>

          {/* Empty state banner for brand-new accounts */}
          {data.totalLoggedDays === 0 && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                  No screen-time entries recorded yet
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                  Add your first voluntary daily entry to populate your charts, calculate your illustrative wellbeing score, and receive personalized habit suggestions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/add-usage')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Log First Entry
              </button>
            </div>
          )}

          {/* Today's Category Breakdown */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                  Today's Category Breakdown
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hours logged for {formatShortDate(data.today)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigate(data.todayRecord ? `/edit-usage/${data.todayRecord.id}` : '/add-usage')
                }
                className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                {data.todayRecord ? 'Edit today’s log' : 'Add today’s log'}
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              {todayCats.map(({ key, value, icon: Icon }) => {
                const meta = CATEGORY_META[key];
                const share =
                  data.totalToday > 0 ? Math.round((value / data.totalToday) * 100) : 0;
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                        {meta.label}
                      </span>
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} />
                    </div>
                    <p className="mt-2 font-[var(--font-mono)] text-lg font-semibold tabular-nums text-slate-950 dark:text-white">
                      {formatHours(value)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {share}% of today
                    </p>
                  </div>
                );
              })}
            </div>

            {data.todayAppLogs && data.todayAppLogs.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                  Per-App Breakdown Today
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                  {data.todayAppLogs.map((app) => (
                    <span
                      key={app.id}
                      className={
                        app.is_betting_app
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {app.app_name}: <span className="font-mono tabular-nums">{formatHours(app.hours)}</span>
                      {app.is_betting_app ? ' (Alert)' : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Chart & Score Formula Split */}
          <div className="grid lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Seven-Day Screen-Time Comparison
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pink bars indicate days above your {formatHours(data.dailyGoal)} goal
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/analytics')}
                  className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                >
                  Full Analytics
                </button>
              </div>
              <ChartCanvas
                config={weeklyChartConfig}
                height={270}
                ariaLabel="Seven-day screen time bar chart comparing total hours and education hours"
              />
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Wellbeing Score Formula
                  </h3>
                  <span className="font-[var(--font-mono)] text-sm font-semibold tabular-nums text-indigo-600 dark:text-cyan-400">
                    {data.wellbeing.score !== null ? `${data.wellbeing.score} / 100` : 'Pending'}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {data.wellbeing.summary}
                </p>

                <div className="mt-5 space-y-3.5">
                  {data.wellbeing.breakdown.map((item) => {
                    const pct = Math.round((item.points / item.maxPoints) * 100);
                    return (
                      <div key={item.label}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {item.label}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {item.points}/{item.maxPoints}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.detail}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {data.wellbeing.disclaimer}
              </p>
            </section>
          </div>

          {/* Recommendations & Recent Activity */}
          <div className="grid lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-4">
                Personalized Suggestions
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recommendations.map((rec) => (
                  <div key={rec.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {rec.title}
                      </p>
                      <span
                        className={`text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          rec.priority === 'high'
                            ? 'text-rose-600 dark:text-rose-400'
                            : rec.priority === 'positive'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {rec.metric}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {rec.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 overflow-hidden">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                  Recent Activity
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                >
                  View All History
                </button>
              </div>

              {data.recentActivity.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No recent entries yet. Click "Log Usage" to add your first day.
                </div>
              ) : (
                <div className="overflow-x-auto -mx-6 px-6">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 text-left font-medium">Date</th>
                        <th className="py-2.5 text-right font-medium">Study</th>
                        <th className="py-2.5 text-right font-medium">Social</th>
                        <th className="py-2.5 text-right font-medium">Gaming</th>
                        <th className="py-2.5 text-right font-medium">Total</th>
                        <th className="py-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {data.recentActivity.map((rec) => (
                        <tr
                          key={rec.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {rec.usage_date}
                          </td>
                          <td className="py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatHours(rec.education)}
                          </td>
                          <td className="py-3 text-right font-mono text-xs tabular-nums text-pink-600 dark:text-pink-400">
                            {formatHours(rec.social_media)}
                          </td>
                          <td className="py-3 text-right font-mono text-xs tabular-nums text-violet-600 dark:text-violet-400">
                            {formatHours(rec.gaming)}
                          </td>
                          <td
                            className={`py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                              rec.total_hours > data.dailyGoal
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {formatHours(rec.total_hours)}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate(`/edit-usage/${rec.id}`)}
                              className="text-xs font-medium text-indigo-600 dark:text-cyan-400 hover:underline"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
