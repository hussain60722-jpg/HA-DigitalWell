export type PlanTier = 'free' | 'premium' | 'gold';
export type PlanCode = 'free' | 'premium_1m' | 'premium_3m' | 'gold_1y';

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

export const PLAN_CATALOG: Record<PlanCode, PlanDefinition> = {
  free: {
    code: 'free',
    tier: 'free',
    name: 'Student Free',
    badge: 'Starter',
    durationLabel: 'Forever',
    durationDays: 0,
    priceInr: 0,
    monthlyEquivalentInr: 0,
    savingsLabel: '',
    tagline: 'Essential daily tracking for getting started with healthy screen habits.',
    highlighted: false,
    features: [
      'Daily screen-time & per-app logging',
      'Basic 7-day history & wellbeing score',
      'Single daily screen-time goal',
      'Manual Email & WhatsApp report links',
      'Indian college directory & login protection',
    ],
  },
  premium_1m: {
    code: 'premium_1m',
    tier: 'premium',
    name: 'Premium Monthly',
    badge: 'Offer',
    durationLabel: '1 Month',
    durationDays: 30,
    priceInr: 99,
    monthlyEquivalentInr: 99,
    savingsLabel: 'Student offer · ₹99/mo',
    tagline: 'Unlock automated daily reports, deep analytics, and focus coaching.',
    highlighted: false,
    features: [
      'Everything in Student Free',
      'Automatic daily Email & WhatsApp summaries*',
      '90-day trend analytics & category charts',
      'Custom limits for Social, Gaming & Entertainment',
      'Focus Studio Pomodoro presets & streak logs',
      'Bulk CSV screen-time import & full export',
    ],
  },
  premium_3m: {
    code: 'premium_3m',
    tier: 'premium',
    name: 'Premium 3 Months',
    badge: 'Popular',
    durationLabel: '3 Months',
    durationDays: 90,
    priceInr: 299,
    monthlyEquivalentInr: 100,
    savingsLabel: 'One-time 90-day pass',
    tagline: 'Ideal for a full semester exam cycle with zero monthly renewals.',
    highlighted: true,
    features: [
      'Everything in Premium Monthly',
      'Continuous 90-day exam-season tracking',
      'Priority betting-app risk alert queuing',
      'Deep Study vs Leisure balance breakdowns',
      'Focus Studio 50/10 & 90m Exam Sprint timer',
      'Premium member badge on your profile',
    ],
  },
  gold_1y: {
    code: 'gold_1y',
    tier: 'gold',
    name: 'Gold Annual Pass',
    badge: 'Best Value',
    durationLabel: '1 Year',
    durationDays: 365,
    priceInr: 999,
    monthlyEquivalentInr: 83,
    savingsLabel: 'Save ₹189 vs monthly',
    tagline: 'Full-year mastery with family/mentor safety alerts and verified certificates.',
    highlighted: true,
    features: [
      'Everything in Premium (Full 365 days)',
      'Trusted parent / mentor auto-alert contact*',
      'Printable Gold Digital Discipline Certificate',
      'Annual wellbeing insights & goal milestone logs',
      'Priority support & early access to new tools',
      'Verified Gold Member badge across workspace',
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [
  PLAN_CATALOG.free,
  PLAN_CATALOG.premium_1m,
  PLAN_CATALOG.premium_3m,
  PLAN_CATALOG.gold_1y,
];

export function isPaidPlanCode(value: unknown): value is Exclude<PlanCode, 'free'> {
  return value === 'premium_1m' || value === 'premium_3m' || value === 'gold_1y';
}

export function isValidPlanCode(value: unknown): value is PlanCode {
  return value === 'free' || isPaidPlanCode(value);
}

export function hasTierAccess(currentTier: PlanTier, required: PlanTier): boolean {
  const rank: Record<PlanTier, number> = { free: 0, premium: 1, gold: 2 };
  return (rank[currentTier] ?? 0) >= (rank[required] ?? 0);
}

export function computeExpiryIso(baseIso: string | null, durationDays: number): string {
  const now = new Date();
  let start = now;
  if (baseIso) {
    const parsed = new Date(baseIso.replace(' ', 'T') + (baseIso.endsWith('Z') ? '' : 'Z'));
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > now.getTime()) {
      start = parsed;
    }
  }
  const expires = new Date(start.getTime() + durationDays * 24 * 60 * 60 * 1000);
  return expires.toISOString();
}
