import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../components/AppContext';
import { ChartCanvas } from '../components/ChartCanvas';
import { DashboardShell } from '../components/DashboardShell';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, CATEGORY_META, apiRequest, formatHours } from '../lib/api';
import type {
  AdminOverviewPayload,
  AdminStudentDetailPayload,
  AdminStudentRow,
  PlanCode,
} from '../types';

const CATEGORY_ORDER: Array<keyof typeof CATEGORY_META> = [
  'education',
  'social_media',
  'entertainment',
  'gaming',
  'communication',
  'betting_apps',
  'other',
];

export function AdminDashboardPage() {
  const { theme } = useApp();
  const { notify } = useFeedback();
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [riskOnly, setRiskOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'students' | 'alerts' | 'orders' | 'automation' | 'logins' | 'sent'>('students');
  const [selectedStudent, setSelectedStudent] = useState<AdminStudentRow | null>(null);
  const [studentDetail, setStudentDetail] = useState<AdminStudentDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  // Automation & UPI settings form state
  const [upiId, setUpiId] = useState('');
  const [merchantName, setMerchantName] = useState('HA DigitalWell');
  const [autoReports, setAutoReports] = useState(true);
  const [autoAlerts, setAutoAlerts] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testWa, setTestWa] = useState('');
  const [grantPlanCode, setGrantPlanCode] = useState<PlanCode>('free');

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview');
      setData(res);
      setUpiId(res.automationSettings.upi_id || '');
      setMerchantName(res.automationSettings.merchant_name || 'HA DigitalWell');
      setAutoReports(res.automationSettings.auto_dispatch_on_log);
      setAutoAlerts(res.automationSettings.auto_dispatch_alerts);
      setTestEmail((prev) => prev || res.creatorEmail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load creator dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const openStudentDetail = useCallback(async (student: AdminStudentRow) => {
    setSelectedStudent(student);
    setGrantPlanCode(student.plan_code);
    setStudentDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await apiRequest<AdminStudentDetailPayload>(`/api/admin/students/${student.id}`);
      setStudentDetail(detail);
      setGrantPlanCode(detail.student.plan_code);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : 'Could not load student history.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const closeStudentDetail = () => {
    setSelectedStudent(null);
    setStudentDetail(null);
    setDetailError(null);
  };

  useEffect(() => {
    if (!selectedStudent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeStudentDetail();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStudent]);

  const handleResolveAlert = async (alertId: number) => {
    try {
      await apiRequest(`/api/admin/alerts/${alertId}/resolve`, { method: 'POST' });
      notify('Alert marked as resolved.', 'success');
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not resolve alert.', 'error');
    }
  };

  const handleReviewOrder = async (orderId: number, action: 'approve' | 'reject') => {
    setSending(`order-${orderId}-${action}`);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/orders/${orderId}/review`, {
        method: 'POST',
        body: { action },
      });
      notify(res.message, action === 'approve' ? 'success' : 'info');
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not update payment order.', 'error');
    } finally {
      setSending(null);
    }
  };

  const handleGrantPlan = async () => {
    if (!selectedStudent) return;
    setSending(`grant-${selectedStudent.id}`);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/students/${selectedStudent.id}/plan`, {
        method: 'POST',
        body: { plan_code: grantPlanCode },
      });
      notify(res.message, 'success');
      void loadOverview(true);
      const detail = await apiRequest<AdminStudentDetailPayload>(`/api/admin/students/${selectedStudent.id}`);
      setStudentDetail(detail);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not update student plan.', 'error');
    } finally {
      setSending(null);
    }
  };

  const handleSaveAutomationSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/settings', {
        method: 'PUT',
        body: {
          upi_id: upiId.trim(),
          merchant_name: merchantName.trim(),
          auto_dispatch_on_log: autoReports,
          auto_dispatch_alerts: autoAlerts,
        },
      });
      notify(res.message, 'success');
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleFlushQueue = async () => {
    setSending('flush-queue');
    try {
      const res = await apiRequest<{ sentCount: number; message: string }>('/api/admin/dispatch-queued', {
        method: 'POST',
      });
      notify(res.message, res.sentCount > 0 ? 'success' : 'info');
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not process queued messages.', 'error');
    } finally {
      setSending(null);
    }
  };

  const handleTestMessage = async (channel: 'email' | 'whatsapp') => {
    setSending(`test-${channel}`);
    try {
      const res = await apiRequest<{ delivered: boolean; note: string }>('/api/admin/test-message', {
        method: 'POST',
        body: {
          channel,
          recipient: channel === 'email' ? testEmail.trim() : testWa.trim(),
        },
      });
      notify(res.note, res.delivered ? 'success' : 'info');
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Test dispatch failed.', 'error');
    } finally {
      setSending(null);
    }
  };

  const handleSendBulk = async (channel: 'email' | 'whatsapp') => {
    setSending(`bulk-${channel}`);
    try {
      const res = await apiRequest<{ sentCount: number; preparedCount: number }>('/api/admin/send-report', {
        method: 'POST',
        body: { channel, sendAll: true, kind: 'screen_time_report' },
      });
      notify(
        res.sentCount > 0
          ? `Sent ${res.sentCount} of ${res.preparedCount} ${channel} reports automatically.`
          : `Prepared ${res.preparedCount} ${channel} reports. Use direct ${channel} links or add server Secrets for automatic background sending.`,
        res.sentCount > 0 ? 'success' : 'info'
      );
      void loadOverview(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Failed to send reports.', 'error');
    } finally {
      setSending(null);
    }
  };

  const handleSendSingle = async (student: AdminStudentRow, channel: 'email' | 'whatsapp') => {
    setSending(`single-${student.id}-${channel}`);
    try {
      const kind = student.totalBettingHours > 0 || student.openAlertCount > 0 ? 'betting_alert' : 'screen_time_report';
      const res = await apiRequest<{
        sentCount: number;
        results: Array<{ delivered: boolean; note: string }>;
      }>('/api/admin/send-report', {
        method: 'POST',
        body: { userId: student.id, channel, kind },
      });
      const first = res.results[0];
      notify(
        res.sentCount > 0
          ? `Sent ${channel} report to ${student.full_name}.`
          : first?.note || `Prepared ${channel} report for ${student.full_name}.`,
        res.sentCount > 0 ? 'success' : 'info'
      );
      void loadOverview(true);
      if (selectedStudent?.id === student.id) {
        const detail = await apiRequest<AdminStudentDetailPayload>(`/api/admin/students/${student.id}`);
        setStudentDetail(detail);
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : `Failed to dispatch ${channel} report.`, 'error');
    } finally {
      setSending(null);
    }
  };

  const handleCopyReport = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Report message copied to clipboard.', 'success');
    } catch {
      notify('Could not copy automatically. Please select and copy the message.', 'error');
    }
  };

  const categoryChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const totals = data?.categoryTotals;
    const isDark = theme === 'dark';
    const textColor = isDark ? '#CBD5E1' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.14)';

    return {
      type: 'bar',
      data: {
        labels: CATEGORY_ORDER.map((k) => CATEGORY_META[k].label),
        datasets: [
          {
            label: 'Total Hours Logged',
            data: CATEGORY_ORDER.map((k) => (totals ? totals[k] : 0)),
            backgroundColor: CATEGORY_ORDER.map((k) => CATEGORY_META[k].color),
            borderRadius: 6,
            borderSkipped: false,
            barPercentage: 0.68,
            categoryPercentage: 0.82,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${Number(ctx.raw || 0).toFixed(1)}h across all students`,
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: textColor, callback: (v) => `${v}h`, font: { size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 12, weight: 500 } },
          },
        },
      },
    };
  }, [data?.categoryTotals, theme]);

  const atRiskStudents = useMemo(
    () => (data?.students ?? []).filter((s) => s.totalBettingHours > 0 || s.openAlertCount > 0),
    [data?.students]
  );

  const totalPlatformHours = useMemo(() => {
    if (!data?.categoryTotals) return 0;
    return Math.round(Object.values(data.categoryTotals).reduce((sum, val) => sum + val, 0) * 10) / 10;
  }, [data?.categoryTotals]);

  const filteredStudents = (data?.students ?? []).filter((s) => {
    if (riskOnly && !(s.totalBettingHours > 0 || s.openAlertCount > 0)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.college_name.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      s.state.toLowerCase().includes(q)
    );
  });

  const collegeBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; location: string; count: number; bettingHours: number }>();
    for (const s of data?.students ?? []) {
      const key = s.college_name || 'Unspecified College';
      const existing = map.get(key);
      const loc = [s.city, s.state].filter(Boolean).join(', ');
      if (existing) {
        existing.count += 1;
        existing.bettingHours = Math.round((existing.bettingHours + s.totalBettingHours) * 10) / 10;
      } else {
        map.set(key, { name: key, location: loc, count: 1, bettingHours: s.totalBettingHours });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.bettingHours - a.bettingHours)
      .slice(0, 5);
  }, [data?.students]);

  return (
    <DashboardShell
      sectionLabel="Creator Admin"
      title="Student Activity, Plans & Automation"
      headerAction={
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void loadOverview(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href="/api/admin/export?format=csv"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
        </div>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Registered Accounts</span>
                <Users className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
              </div>
              <p className="mt-2 font-[var(--font-mono)] text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {data.stats.totalUsers}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.stats.activeTodayCount} active today · {data.stats.totalLogins} logins
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Open Betting Alerts</span>
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </div>
              <p
                className={`mt-2 font-[var(--font-mono)] text-3xl font-semibold tabular-nums ${
                  data.stats.openBettingAlertsCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {data.stats.openBettingAlertsCount}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatHours(data.categoryTotals.betting_apps)} betting · {atRiskStudents.length} flagged
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Premium / Gold Revenue</span>
                <Crown className="w-4 h-4 text-amber-500" />
              </div>
              <p className="mt-2 font-[var(--font-mono)] text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
                ₹{data.stats.approvedRevenueInr}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.stats.paidUsersCount} paid · {data.stats.pendingOrdersCount} orders pending
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Auto-Delivery Status</span>
                <Send className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-white">
                Email: {data.dispatchCapabilities.emailApiReady ? 'Auto API Active' : 'Direct Link'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                WA: {data.dispatchCapabilities.whatsappApiReady ? 'Auto API Active' : 'Direct Link'} · {data.stats.queuedNotificationsCount} queued
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-baseline justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Category Breakdown Across All Students
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Aggregated hours from voluntarily logged student reports.
                  </p>
                </div>
                <span className="font-[var(--font-mono)] text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                  {formatHours(totalPlatformHours)} total
                </span>
              </div>
              {totalPlatformHours > 0 ? (
                <ChartCanvas
                  config={categoryChartConfig}
                  height={230}
                  ariaLabel="Total screen time hours by category across all students"
                />
              ) : (
                <div className="h-[230px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  No usage logs recorded yet. Chart updates automatically once students log hours.
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Top Represented Colleges
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                Accounts grouped by Indian college & campus location.
              </p>
              {collegeBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 my-auto">
                  No registered student colleges yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs flex-1">
                  {collegeBreakdown.map((c) => (
                    <li key={c.name} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white truncate">{c.name}</p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {c.location || 'Location not specified'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {c.count} {c.count === 1 ? 'acct' : 'accts'}
                        </p>
                        {c.bettingHours > 0 && (
                          <p className="font-mono text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
                            {formatHours(c.bettingHours)} bet
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-fit">
            {[
              { id: 'students', label: `Students (${data.students.length})` },
              { id: 'alerts', label: `Betting Alerts (${data.alerts.length})` },
              { id: 'orders', label: `Payments & Plans (${data.paymentOrders.length})` },
              { id: 'automation', label: 'Automation & UPI' },
              { id: 'logins', label: `Logins (${data.loginLogs.length})` },
              { id: 'sent', label: `Outbox (${data.notificationLogs.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'students' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by student, college, city, or state..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRiskOnly(false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                      !riskOnly
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-cyan-500 dark:bg-cyan-950/50 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    All ({data.students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiskOnly(true)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                      riskOnly
                        ? 'border-rose-600 bg-rose-50 text-rose-700 dark:border-rose-500 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Betting Risk ({atRiskStudents.length})
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(sending)}
                    onClick={() => void handleSendBulk('email')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Send All Email
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(sending)}
                    onClick={() => void handleSendBulk('whatsapp')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send All WA
                  </button>
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No accounts match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Student</th>
                        <th className="px-3 py-3 text-left font-medium">Plan</th>
                        <th className="px-4 py-3 text-left font-medium">College & Location</th>
                        <th className="px-3 py-3 text-right font-medium">Latest</th>
                        <th className="px-3 py-3 text-right font-medium">Betting</th>
                        <th className="px-3 py-3 text-right font-medium">Score</th>
                        <th className="px-4 py-3 text-right font-medium">Send Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-4 py-3">
                            <button type="button" onClick={() => void openStudentDetail(s)} className="text-left group">
                              <p className="font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-cyan-400">
                                {s.full_name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{s.email}</p>
                            </button>
                          </td>
                          <td className="px-3 py-3 text-xs font-semibold capitalize whitespace-nowrap">
                            <span
                              className={
                                s.effective_plan_tier === 'gold'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : s.effective_plan_tier === 'premium'
                                  ? 'text-indigo-600 dark:text-cyan-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {s.role === 'admin' ? 'Creator' : s.effective_plan_tier}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate">{s.college_name}</p>
                            <p className="text-slate-500 dark:text-slate-400">
                              {[s.city, s.state].filter(Boolean).join(', ') || 'Location not set'}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                            {s.latestRecord ? formatHours(s.latestRecord.total_hours) : '—'}
                          </td>
                          <td
                            className={`px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                              s.totalBettingHours > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            {formatHours(s.totalBettingHours)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                            {s.wellbeingScore !== null ? `${s.wellbeingScore}/100` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <a
                                href={s.reportMailtoUrl}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Email
                              </a>
                              {s.reportWhatsAppUrl ? (
                                <a
                                  href={s.reportWhatsAppUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap shrink-0"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WhatsApp
                                </a>
                              ) : (
                                <span className="text-[11px] text-slate-400">No WA</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'orders' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              {data.paymentOrders.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No Premium (₹99 / ₹299) or Gold (₹999) orders submitted yet.
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">Order Ref</th>
                      <th className="px-4 py-3 text-left font-medium">Student</th>
                      <th className="px-4 py-3 text-left font-medium">Plan</th>
                      <th className="px-3 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 text-left font-medium">UTR Ref</th>
                      <th className="px-4 py-3 text-left font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    {data.paymentOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">{o.order_ref}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{o.full_name}</p>
                          <p className="text-slate-500 dark:text-slate-400">{o.email}</p>
                        </td>
                        <td className="px-4 py-3">{o.plan_name}</td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">₹{o.amount_inr}</td>
                        <td className="px-4 py-3 font-mono">{o.utr_reference || '—'}</td>
                        <td className="px-4 py-3 capitalize font-medium">
                          <span
                            className={
                              o.status === 'approved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : o.status === 'rejected'
                                ? 'text-rose-600 dark:text-rose-400'
                                : o.status === 'submitted'
                                ? 'text-indigo-600 dark:text-cyan-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {o.status !== 'approved' && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={Boolean(sending)}
                                onClick={() => void handleReviewOrder(o.id, 'approve')}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                Approve & Activate
                              </button>
                              {o.status !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={Boolean(sending)}
                                  onClick={() => void handleReviewOrder(o.id, 'reject')}
                                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {activeTab === 'automation' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                    UPI Payment & Auto-Send Controls
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Students see your UPI ID when ordering Premium (₹99 / ₹299) or Gold (₹999).
                  </p>
                </div>

                <form onSubmit={handleSaveAutomationSettings} className="space-y-4">
                  <div>
                    <label htmlFor="admin-upi" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Creator UPI ID (for student plan payments)
                    </label>
                    <input
                      id="admin-upi"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full px-3.5 py-2 font-mono text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-merchant" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Display Merchant Name
                    </label>
                    <input
                      id="admin-merchant"
                      type="text"
                      value={merchantName}
                      onChange={(e) => setMerchantName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAlerts}
                      onChange={(e) => setAutoAlerts(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-indigo-600"
                    />
                    <span className="text-slate-700 dark:text-slate-200">
                      Automatically send/queue supportive betting-app alerts whenever logged (plus Gold mentor alerts)
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoReports}
                      onChange={(e) => setAutoReports(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-indigo-600"
                    />
                    <span className="text-slate-700 dark:text-slate-200">
                      Automatically send/queue daily app-by-app summary reports for Premium & Gold members on each log
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Controls
                  </button>
                </form>
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                    Live Auto-Delivery Testing & Queue Flush
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Add <span className="font-mono">RESEND_API_KEY</span> + <span className="font-mono">EMAIL_FROM</span> or <span className="font-mono">WHATSAPP_TOKEN</span> + <span className="font-mono">WHATSAPP_PHONE_NUMBER_ID</span> in server Secrets to turn on automatic background sending.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Queued / Ready Messages
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {data.stats.queuedNotificationsCount} waiting in SQLite outbox
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(sending)}
                    onClick={() => void handleFlushQueue()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {sending === 'flush-queue' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Flush Auto-Queue
                  </button>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="Test email address"
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={Boolean(sending)}
                      onClick={() => void handleTestMessage('email')}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      Test Email
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={testWa}
                      onChange={(e) => setTestWa(e.target.value)}
                      placeholder="Test WhatsApp (e.g. 9876543210)"
                      className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={Boolean(sending)}
                      onClick={() => void handleTestMessage('whatsapp')}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      Test WhatsApp
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'alerts' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {data.alerts.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No betting-app risk alerts triggered yet.
                </div>
              ) : (
                data.alerts.map((alert) => (
                  <div key={alert.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            alert.severity === 'high'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {alert.severity === 'high' ? 'High Risk' : 'Warning'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">{alert.usage_date}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{alert.full_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize font-medium text-slate-700 dark:text-slate-300">{alert.status}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-950 dark:text-white">{alert.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">{alert.message}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {alert.reportMailtoUrl && (
                        <a
                          href={alert.reportMailtoUrl}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </a>
                      )}
                      {alert.reportWhatsAppUrl && (
                        <a
                          href={alert.reportWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                      {alert.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => void handleResolveAlert(alert.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'logins' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">{data.loginLogs.length}</strong> events
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Mobile:{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {data.loginLogs.filter((l) => l.device_type === 'Mobile Phone').length}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Laptop / Desktop:{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {data.loginLogs.filter((l) => l.device_type === 'Laptop / Desktop').length}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Via links:{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {data.loginLogs.filter((l) => l.source_link && l.source_link !== 'Direct').length}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/api/admin/export-logins?format=csv"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Logins CSV</span>
                  </a>
                  <a
                    href="/api/admin/export-logins?format=json"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Logins JSON</span>
                  </a>
                </div>
              </div>
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Time (UTC)</th>
                    <th className="px-4 py-3 text-left font-medium">Event</th>
                    <th className="px-4 py-3 text-left font-medium">Student</th>
                    <th className="px-4 py-3 text-left font-medium">Device & Browser</th>
                    <th className="px-4 py-3 text-left font-medium">Source Link</th>
                    <th className="px-4 py-3 text-left font-medium">College & Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.loginLogs.map((log) => (
                    <tr key={log.id} className="text-xs">
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {log.created_at}
                      </td>
                      <td className="px-4 py-3 font-medium capitalize text-slate-800 dark:text-slate-200">
                        {log.event_type}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{log.full_name}</p>
                        <p className="text-slate-500 dark:text-slate-400">{log.email}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {log.device_type || 'Unknown'}
                        </p>
                        {log.browser_os && (
                          <p className="text-slate-500 dark:text-slate-400">{log.browser_os}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {log.source_link || 'Direct'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {log.college_name}
                        {log.location ? ` · ${log.location}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {activeTab === 'sent' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              {data.notificationLogs.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No Email or WhatsApp report dispatches recorded yet.
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">Time (UTC)</th>
                      <th className="px-4 py-3 text-left font-medium">Student</th>
                      <th className="px-4 py-3 text-left font-medium">Channel</th>
                      <th className="px-4 py-3 text-left font-medium">Type</th>
                      <th className="px-4 py-3 text-left font-medium">Mode</th>
                      <th className="px-4 py-3 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    {data.notificationLogs.map((n) => (
                      <tr key={n.id}>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {n.created_at}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{n.full_name}</p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono">{n.recipient}</p>
                        </td>
                        <td className="px-4 py-3 capitalize">{n.channel}</td>
                        <td className="px-4 py-3 capitalize">{n.kind.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3">{n.delivery_mode === 'webhook_api' ? 'Auto API' : 'Direct / Queue'}</td>
                        <td className="px-4 py-3 capitalize font-semibold">
                          <span
                            className={
                              n.status === 'sent'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {n.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>
      ) : null}

      {selectedStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Student details for ${selectedStudent.full_name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeStudentDetail();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                  {selectedStudent.full_name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedStudent.email}
                  {selectedStudent.phone_whatsapp ? ` · +${selectedStudent.phone_whatsapp}` : ''}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {selectedStudent.college_name}
                  {selectedStudent.city || selectedStudent.state
                    ? ` · ${[selectedStudent.city, selectedStudent.state].filter(Boolean).join(', ')}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeStudentDetail}
                aria-label="Close student details"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct Plan Assignment */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400" />
                  Assign / Update Membership Plan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Grant Free, Premium (₹99/1m or ₹299/3m), or Gold (₹999/1y).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={grantPlanCode}
                  onChange={(e) => setGrantPlanCode(e.target.value as PlanCode)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="free">Student Free (₹0)</option>
                  <option value="premium_1m">Premium · 1 Month (₹99)</option>
                  <option value="premium_3m">Premium · 3 Months (₹299)</option>
                  <option value="gold_1y">Gold · 1 Year (₹999)</option>
                </select>
                <button
                  type="button"
                  disabled={Boolean(sending)}
                  onClick={() => void handleGrantPlan()}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
                >
                  Update
                </button>
              </div>
            </div>

            {detailLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading full screen-time history...
              </div>
            )}
            {detailError && <p className="text-xs text-rose-600 dark:text-rose-400">{detailError}</p>}

            {studentDetail && studentDetail.records.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Date</th>
                      <th className="px-2 py-2 text-right font-medium">Edu</th>
                      <th className="px-2 py-2 text-right font-medium">Social</th>
                      <th className="px-2 py-2 text-right font-medium">Gaming</th>
                      <th className="px-2 py-2 text-right font-medium">Betting</th>
                      <th className="px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    {studentDetail.records.slice(0, 10).map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">{r.usage_date}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{formatHours(r.education)}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{formatHours(r.social_media)}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{formatHours(r.gaming)}</td>
                        <td
                          className={`px-2 py-2 text-right font-mono tabular-nums font-semibold ${
                            r.betting_apps > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                          }`}
                        >
                          {formatHours(r.betting_apps)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">{formatHours(r.total_hours)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Formatted Message Preview</p>
                <button
                  type="button"
                  onClick={() => void handleCopyReport(selectedStudent.reportPreview)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3 h-3" />
                  Copy Report
                </button>
              </div>
              <pre className="whitespace-pre-wrap text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-700 dark:text-slate-300 max-h-44 overflow-y-auto">
                {selectedStudent.reportPreview}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(sending)}
                  onClick={() => void handleSendSingle(selectedStudent, 'email')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  Log & Send Email API
                </button>
                <button
                  type="button"
                  disabled={Boolean(sending) || !selectedStudent.phone_whatsapp}
                  onClick={() => void handleSendSingle(selectedStudent, 'whatsapp')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Log & Send WA API
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={selectedStudent.reportMailtoUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Open Email
                </a>
                {selectedStudent.reportWhatsAppUrl && (
                  <a
                    href={selectedStudent.reportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Open WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
