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

const KNOWN_BETTING_KEYWORDS = [
  'dream11',
  'my11circle',
  'mpl',
  'winzo',
  'zupee',
  'rummy',
  'junglee rummy',
  'pokerbaazi',
  'adda52',
  '1xbet',
  'betway',
  'parimatch',
  'stake',
  'bet365',
  'fairplay',
  'lotus365',
  'teen patti',
  'aviator',
  'fantasy',
  'betting',
  'casino',
  'gambl',
  'ludo supreme',
  'howzat',
  'vision11',
];

export function isKnownBettingAppName(appName: string): boolean {
  const lower = appName.trim().toLowerCase();
  if (!lower) return false;
  return KNOWN_BETTING_KEYWORDS.some((kw) => lower.includes(kw));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeWellbeingScore(
  records: UsageRecord[],
  dailyGoal: number
): WellbeingScoreResult {
  const disclaimer =
    'Illustrative self-reflection metric calculated from your logged habits. It is not a medical or clinical assessment.';

  if (records.length === 0) {
    return {
      score: null,
      category: 'No Data Yet',
      summary: 'Log your first day of screen time to calculate your Digital Wellbeing Score.',
      disclaimer,
      breakdown: [
        { label: 'Daily Goal Adherence', points: 0, maxPoints: 35, detail: 'Compares average total hours against your daily goal' },
        { label: 'Leisure & Risk Restraint', points: 0, maxPoints: 30, detail: 'Measures share of social, gaming, betting & entertainment' },
        { label: 'Study & Focus Balance', points: 0, maxPoints: 20, detail: 'Rewards educational screen time within your day' },
        { label: 'Habit Consistency', points: 0, maxPoints: 15, detail: 'Percentage of logged days meeting your goal' },
      ],
    };
  }

  const safeGoal = dailyGoal > 0 ? dailyGoal : 4;
  const recent = records.slice(0, 7);
  const count = recent.length;

  const avgTotal = recent.reduce((s, r) => s + r.total_hours, 0) / count;
  const avgSocial = recent.reduce((s, r) => s + r.social_media, 0) / count;
  const avgGaming = recent.reduce((s, r) => s + r.gaming, 0) / count;
  const avgBetting = recent.reduce((s, r) => s + (r.betting_apps || 0), 0) / count;
  const avgEducation = recent.reduce((s, r) => s + r.education, 0) / count;
  const avgEntertainment = recent.reduce((s, r) => s + r.entertainment, 0) / count;

  const goalRatio = avgTotal / safeGoal;
  let goalPoints = 35;
  if (goalRatio > 1) {
    goalPoints = clamp(Math.round(35 - (goalRatio - 1) * 35), 0, 35);
  }

  const nonProductive = avgSocial + avgGaming + avgEntertainment + avgBetting;
  const nonProductiveShare = avgTotal > 0 ? nonProductive / avgTotal : 0;
  let leisurePoints = clamp(
    Math.round(30 * (1 - clamp((nonProductiveShare - 0.3) / 0.55, 0, 1))),
    0,
    30
  );
  // Extra penalty for sustained betting/real-money gaming app usage
  if (avgBetting >= 0.5) {
    leisurePoints = Math.max(0, leisurePoints - Math.min(18, Math.round(avgBetting * 10)));
  }

  const eduShare = avgTotal > 0 ? avgEducation / avgTotal : 0;
  const eduByShare = clamp(eduShare / 0.4, 0, 1);
  const eduByHours = clamp(avgEducation / Math.min(2.5, safeGoal * 0.5), 0, 1);
  const educationPoints = clamp(Math.round(20 * Math.max(eduByShare, eduByHours)), 0, 20);

  const daysWithinGoal = recent.filter((r) => r.total_hours <= safeGoal).length;
  const consistencyRatio = daysWithinGoal / count;
  const consistencyPoints = clamp(Math.round(15 * consistencyRatio), 0, 15);

  const score = clamp(goalPoints + leisurePoints + educationPoints + consistencyPoints, 0, 100);

  let category = 'Needs Attention';
  let summary = 'Non-productive usage is consistently above your target. Small daily adjustments will lift this score quickly.';
  if (avgBetting >= 1) {
    category = 'High Risk Alert';
    summary = 'Frequent betting or real-money gaming app usage is impacting your wellbeing score. Consider setting strict app limits and talking to a trusted friend or counselor.';
  } else if (score >= 85) {
    category = 'Well Balanced';
    summary = 'Your recent logs show disciplined screen limits and a strong ratio of educational focus.';
  } else if (score >= 70) {
    category = 'Steady Habits';
    summary = 'You are mostly within your screen-time targets with room to trim passive scrolling or late gaming.';
  } else if (score >= 50) {
    category = 'Moderate Balance';
    summary = 'A few high-usage categories are pulling your average past your daily goal.';
  }

  return {
    score,
    category,
    summary,
    disclaimer,
    breakdown: [
      {
        label: 'Daily Goal Adherence',
        points: goalPoints,
        maxPoints: 35,
        detail: `Avg ${round1(avgTotal)}h/day vs ${round1(safeGoal)}h goal`,
      },
      {
        label: 'Leisure & Risk Restraint',
        points: leisurePoints,
        maxPoints: 30,
        detail: `${Math.round(nonProductiveShare * 100)}% non-study${avgBetting > 0 ? ` · ${round1(avgBetting)}h betting apps` : ''}`,
      },
      {
        label: 'Study & Focus Balance',
        points: educationPoints,
        maxPoints: 20,
        detail: `${round1(avgEducation)}h/day (${Math.round(eduShare * 100)}%) education`,
      },
      {
        label: 'Habit Consistency',
        points: consistencyPoints,
        maxPoints: 15,
        detail: `${daysWithinGoal} of ${count} recent logged days within goal`,
      },
    ],
  };
}

export function generateRecommendations(
  records: UsageRecord[],
  todayRecord: UsageRecord | null,
  dailyGoal: number
): Recommendation[] {
  const recs: Recommendation[] = [];

  if (records.length === 0) {
    return [
      {
        id: 'onboarding-start',
        priority: 'info',
        title: 'Start with today’s baseline',
        message: 'Record your voluntary screen-time estimates or upload a CSV export to unlock tailored habit feedback and per-app reports.',
        metric: '0 days logged',
      },
      {
        id: 'onboarding-goal',
        priority: 'info',
        title: 'Review your daily target',
        message: `Your current goal is set to ${round1(dailyGoal)} hours per day. You can fine-tune it anytime in Settings.`,
        metric: `${round1(dailyGoal)}h daily goal`,
      },
    ];
  }

  const ref = todayRecord ?? records[0];
  const recent = records.slice(0, 7);
  const avgTotal = recent.reduce((s, r) => s + r.total_hours, 0) / recent.length;
  const daysWithinGoal = recent.filter((r) => r.total_hours <= dailyGoal).length;

  if ((ref.betting_apps || 0) > 0) {
    const bh = round1(ref.betting_apps || 0);
    recs.push({
      id: 'betting-risk',
      priority: 'high',
      title: 'Pause betting & real-money gaming apps',
      message: `You logged ${bh}h on betting or real-money gaming apps on ${ref.usage_date}. These apps are built to encourage repeat deposits—consider setting a strict lock, deleting saved payment methods, and reaching out to a counselor or trusted friend if stopping feels difficult.`,
      metric: `${bh}h betting risk`,
    });
  }

  if (ref.total_hours > dailyGoal * 1.15) {
    const over = round1(ref.total_hours - dailyGoal);
    recs.push({
      id: 'excessive-total',
      priority: 'high',
      title: 'Step back with structured screen breaks',
      message: `Your latest log (${round1(ref.total_hours)}h) exceeded your ${round1(dailyGoal)}h goal by ${over}h. Try the 20-20-20 eye-rest rule and keep your phone in another room during study blocks.`,
      metric: `+${over}h over goal`,
    });
  }

  if (ref.social_media >= 2) {
    recs.push({
      id: 'high-social',
      priority: ref.social_media >= 3 ? 'high' : 'medium',
      title: 'Reduce passive social scrolling',
      message: `Social media accounted for ${round1(ref.social_media)}h on ${ref.usage_date}. Silencing non-urgent app alerts and batch-checking messages twice a day can reclaim over an hour.`,
      metric: `${round1(ref.social_media)}h social`,
    });
  }

  if (ref.gaming >= 1.5) {
    recs.push({
      id: 'high-gaming',
      priority: ref.gaming >= 2.5 ? 'high' : 'medium',
      title: 'Schedule intentional gaming windows',
      message: `Gaming reached ${round1(ref.gaming)}h on ${ref.usage_date}. Set a fixed timer before starting a session so leisure stays predictable and protects sleep.`,
      metric: `${round1(ref.gaming)}h gaming`,
    });
  }

  if (ref.education < 1 && ref.total_hours >= 2) {
    recs.push({
      id: 'low-education',
      priority: 'medium',
      title: 'Protect a focused study session',
      message: `Educational usage was ${round1(ref.education)}h on ${ref.usage_date}. Blocking 45 minutes for coursework before opening entertainment apps helps shift your balance.`,
      metric: `${round1(ref.education)}h study`,
    });
  }

  if (recs.length === 0 && recent.length >= 3 && daysWithinGoal === recent.length) {
    recs.push({
      id: 'consistent-streak',
      priority: 'positive',
      title: 'Consistent healthy routine',
      message: `You stayed at or below your ${round1(dailyGoal)}h daily target across all ${recent.length} of your latest logged days.`,
      metric: `${daysWithinGoal}/${recent.length} days on target`,
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'steady-pace',
      priority: 'info',
      title: 'Steady tracking progress',
      message: `Your recent average is ${round1(avgTotal)}h per day against a ${round1(dailyGoal)}h target.`,
      metric: `${daysWithinGoal}/${recent.length} days on target`,
    });
  }

  return recs.slice(0, 4);
}

export function buildAnalyticsPayload(
  allRecords: UsageRecord[],
  days: number,
  dailyGoal: number
) {
  const today = getTodayIso();
  const startDate = shiftIsoDate(today, -(days - 1));
  const filtered = allRecords
    .filter((r) => r.usage_date >= startDate && r.usage_date <= today)
    .sort((a, b) => a.usage_date.localeCompare(b.usage_date));

  const mapByDate = new Map<string, UsageRecord>();
  for (const r of filtered) {
    mapByDate.set(r.usage_date, r);
  }

  const dailySeries = [];
  for (let i = 0; i < days; i++) {
    const dt = shiftIsoDate(startDate, i);
    const rec = mapByDate.get(dt);
    dailySeries.push({
      date: dt,
      total: rec ? round1(rec.total_hours) : 0,
      social_media: rec ? round1(rec.social_media) : 0,
      gaming: rec ? round1(rec.gaming) : 0,
      betting_apps: rec ? round1(rec.betting_apps || 0) : 0,
      education: rec ? round1(rec.education) : 0,
      entertainment: rec ? round1(rec.entertainment) : 0,
      communication: rec ? round1(rec.communication) : 0,
      other: rec ? round1(rec.other) : 0,
      goal: round1(dailyGoal),
    });
  }

  const categoryTotals = {
    education: round1(filtered.reduce((s, r) => s + r.education, 0)),
    social_media: round1(filtered.reduce((s, r) => s + r.social_media, 0)),
    gaming: round1(filtered.reduce((s, r) => s + r.gaming, 0)),
    betting_apps: round1(filtered.reduce((s, r) => s + (r.betting_apps || 0), 0)),
    entertainment: round1(filtered.reduce((s, r) => s + r.entertainment, 0)),
    communication: round1(filtered.reduce((s, r) => s + r.communication, 0)),
    other: round1(filtered.reduce((s, r) => s + r.other, 0)),
  };

  const totalHours = round1(filtered.reduce((s, r) => s + r.total_hours, 0));
  const loggedDays = filtered.length;
  const avgDailyHours = loggedDays > 0 ? round1(totalHours / loggedDays) : 0;
  const daysWithinGoal = filtered.filter((r) => r.total_hours <= dailyGoal).length;

  const weeklyBuckets = [];
  const bucketCount = Math.ceil(days / 7);
  for (let w = bucketCount - 1; w >= 0; w--) {
    const endIdx = days - 1 - w * 7;
    const startIdx = Math.max(0, endIdx - 6);
    const slice = dailySeries.slice(startIdx, endIdx + 1);
    const loggedInSlice = slice.filter((d) => d.total > 0 || mapByDate.has(d.date));
    const sumTotal = slice.reduce((s, d) => s + d.total, 0);
    const sumEdu = slice.reduce((s, d) => s + d.education, 0);
    const sumLeisure = slice.reduce(
      (s, d) => s + d.social_media + d.gaming + d.entertainment + d.betting_apps,
      0
    );
    const labelStart = slice[0].date.slice(5);
    const labelEnd = slice[slice.length - 1].date.slice(5);
    weeklyBuckets.push({
      label: bucketCount === 1 ? 'This Week' : `${labelStart}–${labelEnd}`,
      avgHours: loggedInSlice.length > 0 ? round1(sumTotal / loggedInSlice.length) : 0,
      education: round1(sumEdu),
      leisure: round1(sumLeisure),
      daysLogged: loggedInSlice.length,
    });
  }

  const descRecords = [...filtered].sort((a, b) => b.usage_date.localeCompare(a.usage_date));
  const wellbeing = computeWellbeingScore(descRecords, dailyGoal);

  return {
    days,
    startDate,
    endDate: today,
    loggedDays,
    totalHours,
    avgDailyHours,
    daysWithinGoal,
    dailyGoal: round1(dailyGoal),
    categoryTotals,
    dailySeries,
    weeklyBuckets,
    eduVsEntertainment: {
      education: categoryTotals.education,
      entertainment: categoryTotals.entertainment,
      social_media: categoryTotals.social_media,
      gaming: categoryTotals.gaming,
      betting_apps: categoryTotals.betting_apps,
    },
    wellbeing,
  };
}
