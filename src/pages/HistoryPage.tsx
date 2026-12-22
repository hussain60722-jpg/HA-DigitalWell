import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest, formatHours } from '../lib/api';
import type { UsageListPayload, UsageRecord } from '../types';

export function HistoryPage() {
  const { user, navigate } = useApp();
  const { confirm, notify } = useFeedback();

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('date_desc');
  const [data, setData] = useState<UsageListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (sort) qs.set('sort', sort);
      const res = await apiRequest<UsageListPayload>(`/api/usage?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load usage history.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, search, sort, toDate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  const handleDelete = async (record: UsageRecord) => {
    const ok = await confirm({
      title: `Delete entry for ${record.usage_date}?`,
      description: `This permanently removes the ${formatHours(record.total_hours)} usage record from your SQLite database.`,
      confirmLabel: 'Delete Record',
      destructive: true,
    });
    if (!ok) return;

    try {
      const res = await apiRequest<{ message: string }>(`/api/usage/${record.id}`, {
        method: 'DELETE',
      });
      notify(res.message, 'success');
      void loadHistory();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Failed to delete record.', 'error');
    }
  };

  const dailyGoal = user?.daily_goal ?? 4;

  return (
    <DashboardShell
      sectionLabel="Records"
      title="Usage History"
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/add-usage')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Entry</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Weekly & Monthly summaries */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Last 7 Days Summary
            </p>
            <div className="mt-3 flex items-baseline gap-6 flex-wrap">
              <div>
                <p className="font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                  {formatHours(data?.summaries.weekly.total ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total hours</p>
              </div>
              <div>
                <p className="font-[var(--font-mono)] text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatHours(data?.summaries.weekly.education ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Education</p>
              </div>
              <div>
                <p className="font-[var(--font-mono)] text-xl font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatHours(data?.summaries.weekly.average ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Avg ({data?.summaries.weekly.days ?? 0} days)
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Last 30 Days Summary
            </p>
            <div className="mt-3 flex items-baseline gap-6 flex-wrap">
              <div>
                <p className="font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                  {formatHours(data?.summaries.monthly.total ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total hours</p>
              </div>
              <div>
                <p className="font-[var(--font-mono)] text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatHours(data?.summaries.monthly.education ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Education</p>
              </div>
              <div>
                <p className="font-[var(--font-mono)] text-xl font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatHours(data?.summaries.monthly.average ?? 0)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Avg ({data?.summaries.monthly.days ?? 0} days)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search date (e.g. 2026-12)"
              aria-label="Search usage records by date"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="Filter from date"
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="Filter to date"
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort records"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="date_desc">Date: Newest first</option>
            <option value="date_asc">Date: Oldest first</option>
            <option value="total_desc">Total: Highest first</option>
            <option value="total_asc">Total: Lowest first</option>
          </select>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* History table */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : !data || data.records.length === 0 ? (
            <div className="p-12 text-center">
              <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                No matching screen-time records
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Try clearing your filters or record your first daily log.
              </p>
              {(search || fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFromDate('');
                    setToDate('');
                  }}
                  className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Date</th>
                    <th className="px-3 py-3 text-right font-medium">Education</th>
                    <th className="px-3 py-3 text-right font-medium">Social</th>
                    <th className="px-3 py-3 text-right font-medium">Gaming</th>
                    <th className="px-3 py-3 text-right font-medium">Betting</th>
                    <th className="px-3 py-3 text-right font-medium">Entertainment</th>
                    <th className="px-3 py-3 text-right font-medium">Comm.</th>
                    <th className="px-3 py-3 text-right font-medium">Other</th>
                    <th className="px-3 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.records.map((rec) => {
                    const over = rec.total_hours > dailyGoal;
                    return (
                      <tr
                        key={rec.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {rec.usage_date}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatHours(rec.education)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-pink-600 dark:text-pink-400">
                          {formatHours(rec.social_media)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-violet-600 dark:text-violet-400">
                          {formatHours(rec.gaming)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono text-xs tabular-nums ${
                            (rec.betting_apps || 0) > 0
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {formatHours(rec.betting_apps || 0)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-blue-600 dark:text-blue-400">
                          {formatHours(rec.entertainment)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-cyan-600 dark:text-cyan-400">
                          {formatHours(rec.communication)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatHours(rec.other)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                            over
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-950 dark:text-white'
                          }`}
                        >
                          {formatHours(rec.total_hours)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/edit-usage/${rec.id}`)}
                              aria-label={`Edit ${rec.usage_date}`}
                              className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 dark:hover:text-cyan-300 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(rec)}
                              aria-label={`Delete ${rec.usage_date}`}
                              className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
