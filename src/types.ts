export type PlanTier = 'free' | 'premium' | 'gold';
export type PlanCode = 'free' | 'premium_1m' | 'premium_3m' | 'gold_1y';

export interface User {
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
  plan_tier: PlanTier;
  plan_code: PlanCode;
  plan_expires_at: string | null;
  effective_plan_tier: PlanTier;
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

export interface UsageRecord {
  id: number;
  user_id: number;
  usage_date: string;
  social_media: number;
  gaming: number;
  betting_apps: number;
  education: number;
  entertainment: number;
  communication: number;
  other: number;
  total_hours: number;
  created_at: string;
  updated_at: string;
}

export interface AppUsageLog {
  id: number;
  user_id: number;
  usage_record_id: number;
  usage_date: string;
  app_name: string;
  category: string;
  hours: number;
  is_betting_app: number;
  created_at: string;
}

export interface AlertItem {
  id: number;
  user_id: number;
  usage_date: string;
  severity: 'warning' | 'high';
  category: string;
  title: string;
  message: string;
  betting_hours: number;
  total_hours: number;
  status: 'open' | 'sent' | 'resolved';
  created_at: string;
  full_name?: string;
  email?: string;
  college_name?: string;
  phone_whatsapp?: string;
  city?: string;
  state?: string;
  reportMailtoUrl?: string;
  reportWhatsAppUrl?: string | null;
}

export interface ScoreBreakdownItem {
  label: string;
  points: number;
  maxPoints: number;
  detail: string;
}

export interface WellbeingScoreResult {
  score: number | null;
  category: string;
  summary: string;
  disclaimer: string;
  breakdown: ScoreBreakdownItem[];
}

export interface Recommendation {
  id: string;
  priority: 'high' | 'medium' | 'positive' | 'info';
  title: string;
  message: string;
  metric: string;
}

export interface DispatchCapabilities {
  emailApiReady: boolean;
  whatsappApiReady: boolean;
}

export interface DashboardPayload {
  today: string;
  dailyGoal: number;
  todayRecord: UsageRecord | null;
  todayAppLogs: AppUsageLog[];
  totalToday: number;
  remainingGoal: number;
  avgDailyHours: number;
  totalLoggedDays: number;
  wellbeing: WellbeingScoreResult;
  weeklySeries: Array<{
    date: string;
    total: number;
    education: number;
    social_media: number;
    gaming: number;
    betting_apps: number;
    entertainment: number;
    goal: number;
  }>;
  recentActivity: UsageRecord[];
  recommendations: Recommendation[];
  openAlerts: AlertItem[];
  dispatchCapabilities: DispatchCapabilities;
}

export interface UsageListPayload {
  records: UsageRecord[];
  summaries: {
    weekly: { days: number; total: number; education: number; average: number };
    monthly: { days: number; total: number; education: number; average: number };
  };
}

export interface AnalyticsPayload {
  days: number;
  startDate: string;
  endDate: string;
  loggedDays: number;
  totalHours: number;
  avgDailyHours: number;
  daysWithinGoal: number;
  dailyGoal: number;
  categoryTotals: {
    education: number;
    social_media: number;
    gaming: number;
    betting_apps: number;
    entertainment: number;
    communication: number;
    other: number;
  };
  dailySeries: Array<{
    date: string;
    total: number;
    social_media: number;
    gaming: number;
    betting_apps: number;
    education: number;
    entertainment: number;
    communication: number;
    other: number;
    goal: number;
  }>;
  weeklyBuckets: Array<{
    label: string;
    avgHours: number;
    education: number;
    leisure: number;
    daysLogged: number;
  }>;
  eduVsEntertainment: {
    education: number;
    entertainment: number;
    social_media: number;
    gaming: number;
    betting_apps: number;
  };
  wellbeing: WellbeingScoreResult;
}

export interface AdminStudentRow extends User {
  totalDaysLogged: number;
  totalHoursAll: number;
  totalBettingHours: number;
  latestRecord: UsageRecord | null;
  latestAppLogs: AppUsageLog[];
  wellbeingScore: number | null;
  loginCount: number;
  openAlertCount: number;
  reportMailtoUrl: string;
  reportWhatsAppUrl: string | null;
  reportPreview: string;
}

export interface AdminLoginLog {
  id: number;
  user_id: number;
  email: string;
  full_name: string;
  college_name: string;
  location: string;
  event_type: string;
  device_type?: string;
  browser_os?: string;
  source_link?: string;
  created_at: string;
}

export interface NotificationLogItem {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  channel: 'email' | 'whatsapp';
  kind: string;
  recipient: string;
  subject: string;
  delivery_mode: 'webhook_api' | 'manual_link';
  status: string;
  created_at: string;
}

export interface PlanDefinition {
  code: PlanCode;
  tier: PlanTier;
  name: string;
  badge: string;
  durationLabel: string;
  durationDays: number;
  priceInr: number;
  monthlyEquivalentInr: number;
  savingsLabel: string;
  tagline: string;
  highlighted: boolean;
  features: string[];
}

export interface PaymentOrder {
  id: number;
  order_ref: string;
  user_id: number;
  plan_code: PlanCode;
  plan_tier: PlanTier;
  plan_name: string;
  amount_inr: number;
  duration_days: number;
  payment_method: string;
  utr_reference: string;
  status: 'pending' | 'submitted' | 'approved' | 'rejected';
  admin_note: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  full_name?: string;
  email?: string;
  college_name?: string;
  phone_whatsapp?: string;
}

export interface AdminAutomationSettings {
  upi_id: string;
  merchant_name: string;
  auto_dispatch_on_log: boolean;
  auto_dispatch_alerts: boolean;
}

export interface FocusSession {
  id: number;
  user_id: number;
  subject: string;
  duration_minutes: number;
  completed_date: string;
  created_at: string;
}

export interface FocusPayload {
  sessions: FocusSession[];
  todayMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  effectiveTier: PlanTier;
  limits: {
    dailyGoal: number;
    social: number;
    gaming: number;
    entertainment: number;
    betting: number;
  };
  latestRecord: UsageRecord | null;
}

export interface CertificatePayload {
  unlocked: boolean;
  certificateId: string;
  studentName: string;
  collegeName: string;
  location: string;
  planTier: PlanTier;
  totalLoggedDays: number;
  totalFocusMinutes: number;
  wellbeingScore: number | null;
  issuedDate: string;
}

export interface AdminOverviewPayload {
  stats: {
    totalUsers: number;
    activeTodayCount: number;
    openBettingAlertsCount: number;
    totalLogins: number;
    totalNotificationsSent: number;
    queuedNotificationsCount: number;
    paidUsersCount: number;
    pendingOrdersCount: number;
    approvedRevenueInr: number;
  };
  categoryTotals: {
    education: number;
    social_media: number;
    gaming: number;
    betting_apps: number;
    entertainment: number;
    communication: number;
    other: number;
  };
  students: AdminStudentRow[];
  loginLogs: AdminLoginLog[];
  alerts: AlertItem[];
  notificationLogs: NotificationLogItem[];
  paymentOrders: PaymentOrder[];
  automationSettings: AdminAutomationSettings;
  dispatchCapabilities: DispatchCapabilities;
  creatorEmail: string;
}

export interface AdminStudentDetailPayload {
  student: User;
  records: UsageRecord[];
  appLogs: AppUsageLog[];
  alerts: AlertItem[];
  loginLogs: AdminLoginLog[];
  notificationLogs: Array<Omit<NotificationLogItem, 'full_name' | 'email'>>;
}
