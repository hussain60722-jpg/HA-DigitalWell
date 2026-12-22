import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { DashboardShell } from '../components/DashboardShell';
import { ChartCanvas } from '../components/ChartCanvas';
import { useApp } from '../components/AppContext';
import { CATEGORY_META, apiRequest, formatHours, formatShortDate } from '../lib/api';
import type { AnalyticsPayload } from '../types';

const RANGES = [7, 30, 90] as const;

export function AnalyticsPage() {
  const { theme, navigate } = useApp();
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<AnalyticsPayload>(`/api/analytics?days=${days}`);
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load analytics.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [days]);

  const isDark = theme === 'dark';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.06)';
  const legendColor = isDark ? '#CBD5E1' : '#334155';

  const doughnutConfig = useMemo<ChartConfiguration<'doughnut'>>(() => {
    const c = data?.categoryTotals;
    return {
      type: 'doughnut',
      data: {
        labels: [
          CATEGORY_META.education.label,
          CATEGORY_META.social_media.label,
          CATEGORY_META.gaming.label,
          CATEGORY_META.betting_apps.label,
          CATEGORY_META.entertainment.label,
          CATEGORY_META.communication.label,
          CATEGORY_META.other.label,
        ],
        datasets: [
          {
            data: c
              ? [c.education, c.social_media, c.gaming, c.betting_apps, c.entertainment, c.communication, c.other]
              : [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: [
              CATEGORY_META.education.color,
              CATEGORY_META.social_media.color,
              CATEGORY_META.gaming.color,
              CATEGORY_META.betting_apps.color,
              CATEGORY_META.entertainment.color,
              CATEGORY_META.communication.color,
              CATEGORY_META.other.color,
            ],
            borderWidth: isDark ? 2 : 2,
            borderColor: isDark ? '#0F172A' : '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, boxHeight: 10, color: legendColor, font: { size: 12 } },
          },
        },
      },
    };
  }, [data, isDark, legendColor]);

  const barConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const series = data?.dailySeries ?? [];
    const displaySeries = series.length > 31 ? series.slice(-30) : series;
    return {
      type: 'bar',
      data: {
        labels: displaySeries.map((d) => formatShortDate(d.date)),
        datasets: [
          {
            label: 'Total Hours',
            data: displaySeries.map((d) => d.total),
            backgroundColor: displaySeries.map((d) =>
              d.total > d.goal ? '#EC4899' : '#4F46E5'
            ),
            borderRadius: 5,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, maxTicksLimit: 10, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor, callback: (v) => `${v}h` },
          },
        },
      },
    };
  }, [data, gridColor, tickColor]);

  const trendConfig = useMemo<ChartConfiguration<'line'>>(() => {
    const series = data?.dailySeries ?? [];
    return {
      type: 'line',
      data: {
        labels: series.map((d) => formatShortDate(d.date)),
        datasets: [
          {
            label: 'Daily Screen Time',
            data: series.map((d) => d.total),
            borderColor: '#2563EB',
            backgroundColor: isDark ? 'rgba(37,99,235,0.18)' : 'rgba(37,99,235,0.10)',
            fill: true,
            tension: 0.3,
            pointRadius: series.length > 35 ? 0 : 3,
          },
          {
            label: 'Daily Goal',
            data: series.map((d) => d.goal),
            borderColor: '#06B6D4',
            borderDash: [5, 5],
            borderWidth: 2,
            pointRadius: 0,
            fill: false,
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
            labels: { boxWidth: 12, color: legendColor, font: { size: 12 } },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, maxTicksLimit: 10, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor, callback: (v) => `${v}h` },
          },
        },
      },
    };
  }, [data, gridColor, isDark, legendColor, tickColor]);

  const eduVsEntConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const e = data?.eduVsEntertainment;
    return {
      type: 'bar',
      data: {
        labels: ['Education', 'Entertainment', 'Social Media', 'Gaming'],
        datasets: [
          {
            label: 'Total Hours in Period',
            data: e ? [e.education, e.entertainment, e.social_media, e.gaming] : [0, 0, 0, 0],
            backgroundColor: ['#10B981', '#3B82F6', '#EC4899', '#8B5CF6'],
            borderRadius: 6,
            maxBarThickness: 56,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor, font: { size: 12 } } },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor, callback: (v) => `${v}h` },
          },
        },
      },
    };
  }, [data, gridColor, tickColor]);

  const socialConfig = useMemo<ChartConfiguration<'line'>>(() => {
    const series = data?.dailySeries ?? [];
    return {
      type: 'line',
      data: {
        labels: series.map((d) => formatShortDate(d.date)),
        datasets: [
          {
            label: 'Social Media',
            data: series.map((d) => d.social_media),
            borderColor: '#EC4899',
            backgroundColor: 'rgba(236,72,153,0.12)',
            fill: true,
            tension: 0.3,
            pointRadius: series.length > 35 ? 0 : 3,
          },
          {
            label: 'Gaming',
            data: series.map((d) => d.gaming),
            borderColor: '#8B5CF6',
            backgroundColor: 'transparent',
            tension: 0.3,
            pointRadius: series.length > 35 ? 0 : 3,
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
            labels: { boxWidth: 12, color: legendColor, font: { size: 12 } },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, maxTicksLimit: 10, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor, callback: (v) => `${v}h` },
          },
        },
      },
    };
  }, [data, gridColor, legendColor, tickColor]);

  const weeklyProgressConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const buckets = data?.weeklyBuckets ?? [];
    return {
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            label: 'Education (h)',
            data: buckets.map((b) => b.education),
            backgroundColor: '#10B981',
            borderRadius: 5,
          },
          {
            label: 'Social, Gaming & Entertainment (h)',
            data: buckets.map((b) => b.leisure),
            backgroundColor: '#6366F1',
            borderRadius: 5,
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
            labels: { boxWidth: 10, boxHeight: 10, color: legendColor, font: { size: 12 } },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor, font: { size: 11 } } },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor, callback: (v) => `${v}h` },
          },
        },
      },
    };
  }, [data, gridColor, legendColor, tickColor]);

  return (
    <DashboardShell
      sectionLabel="Insights"
      title="Analytics & Reports"
      headerAction={
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setDays(r)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                days === r
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {r} days
            </button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Summary KPI strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Period Total</p>
              <p className="mt-2 font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {formatHours(data.totalHours)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.loggedDays} of {data.days} days logged
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily Average</p>
              <p className="mt-2 font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {formatHours(data.avgDailyHours)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Goal {formatHours(data.dailyGoal)} / day
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Days Within Goal</p>
              <p className="mt-2 font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {data.daysWithinGoal} / {data.loggedDays}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.loggedDays > 0
                  ? `${Math.round((data.daysWithinGoal / data.loggedDays) * 100)}% consistency`
                  : 'No logged days yet'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Period Wellbeing Score</p>
              <p className="mt-2 font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-indigo-600 dark:text-cyan-400">
                {data.wellbeing.score !== null ? `${data.wellbeing.score}/100` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.wellbeing.category}
              </p>
            </div>
          </div>

          {data.loggedDays === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <h3 className="text-lg font-semibold text-slate-950 dark:text-white">
                No records found in the last {data.days} days
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Log at least one screen-time entry to generate your category doughnut, trend lines, and weekly progress charts.
              </p>
              <button
                type="button"
                onClick={() => navigate('/add-usage')}
                className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                Log Usage Entry
              </button>
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-6">
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Category-Wise Breakdown
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Share of total hours recorded across all 6 categories
                </p>
                <ChartCanvas config={doughnutConfig} height={280} ariaLabel="Category-wise doughnut chart" />
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Daily Screen-Time Bar Chart
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Pink bars mark days exceeding your {formatHours(data.dailyGoal)} goal
                </p>
                <ChartCanvas config={barConfig} height={280} ariaLabel="Daily screen-time bar chart" />
              </section>

              <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Screen-Time Trend vs Daily Goal ({days} Days)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Compare daily total screen time against your dashed target line
                </p>
                <ChartCanvas config={trendConfig} height={280} ariaLabel="Screen-time trend line chart" />
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Education vs Entertainment & Leisure
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Total hours by primary study and leisure categories
                </p>
                <ChartCanvas config={eduVsEntConfig} height={260} ariaLabel="Education vs entertainment comparison chart" />
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Social Media & Gaming Analysis
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Spot spikes in scrolling or gaming sessions
                </p>
                <ChartCanvas config={socialConfig} height={260} ariaLabel="Social media and gaming analysis line chart" />
              </section>

              <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1">
                  Weekly Progress Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Weekly education hours compared against combined social, gaming, and entertainment hours
                </p>
                <ChartCanvas config={weeklyProgressConfig} height={260} ariaLabel="Weekly progress comparison bar chart" />
              </section>
            </div>
          )}
        </div>
      ) : null}
    </DashboardShell>
  );
}
