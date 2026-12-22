import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Lock,
  Minus,
  Moon,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../components/AppContext';
import { ShareAppModal } from '../components/ShareAppModal';

const HERO_IMG = '/src/assets/images/hero_student_focus_1797872352198.jpg';
const ANALYTICS_IMG = '/src/assets/images/analytics_dashboard_preview_1797955669480.jpg';
const FOCUS_IMG = '/src/assets/images/focus_studio_study_1797955666453.jpg';
const REPORTS_IMG = '/src/assets/images/whatsapp_email_reports_1797955669681.jpg';
const ROUTINE_IMG = '/src/assets/images/wellbeing_routine_1797872352115.jpg';
const CAMPUS_IMG = '/src/assets/images/campus_students_india_1797955669617.jpg';
const BALANCE_IMG = '/src/assets/images/digital_balance_banner_1797872348949.jpg';

const FAQ_ITEMS = [
  {
    q: 'Does HA DigitalWell secretly track my phone or read private messages?',
    a: 'No. The platform strictly uses screen-time numbers that you voluntarily enter or import via CSV. It never monitors your device in the background, reads private chats, or accesses apps without permission.',
  },
  {
    q: 'How do I log my daily usage and individual apps?',
    a: 'After signing in, open Log Usage to enter hours and minutes for Education, Social Media, Gaming, Entertainment, Communication, and Other usage. You can also record specific app names like Instagram, YouTube, or BGMI—or import a CSV summary from your phone.',
  },
  {
    q: 'What happens if betting or real-money gaming apps are logged?',
    a: 'If a student logs a real-money gaming or betting app—or records betting-category time—HA DigitalWell flags it clearly with a supportive safety warning and can queue or send Email and WhatsApp awareness alerts based on consent settings.',
  },
  {
    q: 'How do Email and WhatsApp usage reports work?',
    a: 'You can always generate ready-to-send per-app reports via Email or WhatsApp directly from your account. When live delivery credentials are enabled on the server, Premium and Gold members also receive automated daily summaries and safety alerts.',
  },
  {
    q: 'Can I select my college if it is in Madanapalle or a smaller town?',
    a: 'Yes. The directory defaults to Madanapalle, Andhra Pradesh and includes 314 curated colleges and 310 cities across all 28 states and 8 union territories. If your local college is not listed, simply type its name directly with your city and state.',
  },
  {
    q: 'How do Premium and Gold plans work, and can I share the app?',
    a: 'Every student starts free with full manual logging, charts, and wellbeing scores. You can upgrade to Premium (₹99 for 1 month or ₹299 for 3 months) or the Gold Annual Pass (₹999 for 1 year) anytime from Plans & Offers. Use the Share App button anywhere to send the link via WhatsApp, social media, email, SMS, or a downloadable QR poster.',
  },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  free: boolean | string;
  premium: boolean | string;
  gold: boolean | string;
}> = [
  { feature: 'Daily screen-time & per-app logging', free: true, premium: true, gold: true },
  { feature: 'Wellbeing Score & habit insights', free: true, premium: true, gold: true },
  { feature: 'Analytics history window', free: '7 & 30 days', premium: '7, 30 & 90 days', gold: '7, 30 & 90 days' },
  { feature: 'CSV / JSON data export & CSV import', free: true, premium: true, gold: true },
  { feature: 'Focus Studio timers', free: '25m Pomodoro', premium: '25m / 50m / 90m', gold: '25m / 50m / 90m' },
  { feature: 'Custom category safety limits', free: false, premium: true, gold: true },
  { feature: 'Automated daily Email & WhatsApp reports', free: false, premium: true, gold: true },
  { feature: 'Trusted parent / mentor safety alerts', free: false, premium: false, gold: true },
  { feature: 'Printable Gold Discipline Certificate', free: false, premium: false, gold: true },
];

function SafeImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-slate-200 p-8 text-center ${className}`}
      >
        <ShieldCheck className="w-10 h-10 text-cyan-400 mb-3" />
        <p className="text-sm font-medium">{alt}</p>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function ComparisonCell({ value }: { value: boolean | string }) {
  if (typeof value === 'string') {
    return (
      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
        {value}
      </span>
    );
  }
  if (value) {
    return <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" aria-label="Included" />;
  }
  return <Minus className="w-4 h-4 text-slate-300 dark:text-slate-600 mx-auto" aria-label="Not included" />;
}

export function LandingPage() {
  const { navigate, user, theme, toggleTheme } = useApp();
  const [shareOpen, setShareOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-zone top navigation bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md whitespace-nowrap shrink-0"
          >
            <BrandLogo />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#tour" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              App Tour
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#offers" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Plans
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={() => navigate(user ? '/dashboard' : '/register')}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500"
          >
            {user ? 'Open App' : 'Get Started'}
          </button>
        </div>
      </header>

      <main>
        {/* Hero section */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Student Digital Wellbeing · Voluntary Self-Tracking
              </p>
              <h1 className="mt-4 text-[clamp(2.3rem,4.2vw,3.65rem)] leading-[1.08] font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Your Screen Time Shouldn't Control Your Life.
              </h1>
              <p className="mt-5 text-base lg:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                Understand your daily mobile habits, balance studies with entertainment, run focused study sprints, and share clear screen-time summaries with HA DigitalWell.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {user ? 'Go to Dashboard' : 'Get Started Free'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#tour"
                  className="inline-flex items-center px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  See Inside App
                </a>
                {!user && (
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-cyan-400 transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Student Login
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share App</span>
                </button>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Private SQLite storage</span>
                <span aria-hidden="true">·</span>
                <span>Interactive Chart.js reports</span>
                <span aria-hidden="true">·</span>
                <span>No hidden phone monitoring</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                <SafeImage
                  src={HERO_IMG}
                  alt="College student studying with a notebook while phone rests face-down"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                  <p className="text-sm font-semibold">
                    Take Control of Your Screen. Take Control of Your Life.
                  </p>
                  <p className="mt-1 text-xs text-slate-200">
                    Voluntary daily check-ins turn guesswork into clear weekly study patterns.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width workspace summary strip below hero split */}
          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {[
              { label: 'Daily Categories', value: '6 Tracked', note: 'Study, social, gaming, video & more' },
              { label: 'Wellbeing Score', value: '0 – 100', note: 'Transparent 4-part habit formula' },
              { label: 'Report Windows', value: '7 / 30 / 90d', note: 'Compare weekly and monthly shifts' },
              { label: 'College Directory', value: '314+ India', note: 'Madanapalle, AP & all 36 states/UTs' },
            ].map((item) => (
              <div key={item.label} className="bg-white dark:bg-slate-900 p-6">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="mt-2 font-[var(--font-mono)] text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Visual App Tour */}
        <section id="tour" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Inside HA DigitalWell
              </p>
              <h2 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Everything students need to build calm, consistent digital habits.
              </h2>
              <p className="mt-4 text-base text-slate-600 dark:text-slate-300">
                Take a visual walkthrough of the four everyday workspaces inside the app—designed to be simple enough to use in under a minute a day.
              </p>
            </div>

            <div className="mt-16 space-y-20">
              {/* Tour item 1 */}
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-video">
                    <SafeImage
                      src={ANALYTICS_IMG}
                      alt="Laptop on a student desk displaying daily screen-time bar charts and category balance rings"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="lg:col-span-5">
                  <p className="font-[var(--font-mono)] text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                    01. Screen-Time Analytics & Per-App Logs
                  </p>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                    See exactly where every hour goes.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Log your daily totals in six categories or enter specific apps like Instagram, YouTube, BGMI, or study portals. Import phone screen-time CSV files in seconds and review Chart.js comparisons across 7, 30, or 90 days.
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Automatic education vs. leisure balance ratios</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Early warning detection when betting apps are logged</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Export your full history to CSV or JSON anytime</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Tour item 2 */}
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-5 order-2 lg:order-1">
                  <p className="font-[var(--font-mono)] text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                    02. Focus Studio & Exam Sprint Timers
                  </p>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                    Turn phone-free study blocks into measurable streaks.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Put your phone aside and start a built-in focus timer tailored for real college revision. Every completed session saves directly to your account history so you can watch your focused study hours add up ahead of exams.
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>25-minute Pomodoro included free for every student</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>50-minute Deep Study & 90-minute Exam Sprints on Premium/Gold</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Session notes tied to subjects, labs, or assignments</span>
                    </li>
                  </ul>
                </div>
                <div className="lg:col-span-7 order-1 lg:order-2">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
                    <SafeImage
                      src={FOCUS_IMG}
                      alt="Indian college student studying calmly with an analog timer while phone rests face-down in a tray"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Tour item 3 */}
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
                    <SafeImage
                      src={REPORTS_IMG}
                      alt="Flat-lay of a smartphone, tablet weekly bar chart, eyeglasses, and study planner on a calm desk"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="lg:col-span-5">
                  <p className="font-[var(--font-mono)] text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                    03. Email & WhatsApp Summaries + Safety Alerts
                  </p>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                    Stay accountable without checking a dashboard all day.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Receive structured per-app time summaries via Email or WhatsApp—showing how much time went to study, social media, gaming, or entertainment. If betting-app risk appears, HA DigitalWell triggers supportive safety alerts automatically when enabled.
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>One-click WhatsApp & Email per-app report sharing</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Custom daily limits for social, gaming, video & betting</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>Optional Gold trusted parent or mentor safety alerts</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Tour item 4 — Authentic typographic Gold Certificate preview */}
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-5 order-2 lg:order-1">
                  <p className="font-[var(--font-mono)] text-xs font-semibold text-amber-600 dark:text-amber-400">
                    04. Gold Digital Discipline Certificate
                  </p>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                    Recognize real consistency with a printable certificate.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Students on the Gold Annual Pass unlock a clean, print-ready HA DigitalWell Digital Discipline Certificate reflecting their actual tracked days, average Wellbeing Score, and completed Focus Studio hours.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(user ? '/plans' : '/register')}
                    className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Explore Gold Benefits</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="lg:col-span-7 order-1 lg:order-2">
                  <div className="rounded-2xl bg-slate-950 text-white p-6 sm:p-8 border border-amber-500/40">
                    <div className="rounded-xl border border-amber-400/50 p-6 sm:p-8 text-center bg-gradient-to-b from-slate-900 to-slate-950">
                      <Award className="w-9 h-9 text-amber-400 mx-auto" />
                      <p className="mt-3 text-xs font-medium tracking-wide text-amber-400">
                        Sample Preview · Gold Annual Pass
                      </p>
                      <h4 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        Certificate of Digital Discipline
                      </h4>
                      <p className="mt-3 text-xs text-slate-400">Awarded by HA DigitalWell to</p>
                      <p className="mt-1 text-xl font-semibold text-amber-200 border-b border-amber-400/40 inline-block pb-1 px-6">
                        Your Student Name
                      </p>
                      <p className="mt-4 text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                        For demonstrating balanced screen habits, consistent study focus, and mindful digital wellbeing using self-tracked daily logs.
                      </p>
                      <div className="mt-6 pt-5 border-t border-slate-800 grid grid-cols-3 gap-4 text-center">
                        <div>
                          <p className="font-[var(--font-mono)] text-lg font-bold tabular-nums text-white">86 / 100</p>
                          <p className="text-[11px] text-slate-400">Avg. Score</p>
                        </div>
                        <div>
                          <p className="font-[var(--font-mono)] text-lg font-bold tabular-nums text-white">42 hrs</p>
                          <p className="text-[11px] text-slate-400">Focus Time</p>
                        </div>
                        <div>
                          <p className="font-[var(--font-mono)] text-lg font-bold tabular-nums text-white">30 days</p>
                          <p className="text-[11px] text-slate-400">Days Tracked</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800 py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Platform Capabilities
              </p>
              <h2 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Designed around real college routines, not noisy alerts.
              </h2>
              <p className="mt-4 text-base text-slate-600 dark:text-slate-300">
                Every feature connects directly to your personal account database so your dashboard reflects only the days you actually record.
              </p>
            </div>

            <div className="mt-12 grid md:grid-cols-3 gap-6">
              <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
                      01. Multi-Chart Screen-Time Analytics
                    </h3>
                    <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-cyan-400 shrink-0" />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                    Review daily category breakdowns, seven-day totals against your personal goal, multi-week trend lines, and education versus entertainment comparisons powered by Chart.js.
                  </p>
                </div>
                <div className="mt-8 grid grid-cols-6 gap-2 items-end h-28 pt-4 border-t border-slate-200 dark:border-slate-800">
                  {[
                    { label: 'Mon', h: 52, color: 'bg-blue-600' },
                    { label: 'Tue', h: 74, color: 'bg-indigo-600' },
                    { label: 'Wed', h: 46, color: 'bg-emerald-500' },
                    { label: 'Thu', h: 86, color: 'bg-pink-500' },
                    { label: 'Fri', h: 64, color: 'bg-violet-500' },
                    { label: 'Sat', h: 40, color: 'bg-cyan-500' },
                  ].map((bar) => (
                    <div key={bar.label} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div
                        className={`w-full rounded-t-md ${bar.color} opacity-90`}
                        style={{ height: `${bar.h}%` }}
                      />
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
                      02. Transparent Wellbeing Score
                    </h3>
                    <Clock className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    An understandable 0–100 self-reflection score combining goal adherence, leisure restraint, educational balance, and consistency across recent days.
                  </p>
                </div>
                <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-4">
                  Never presented as a clinical diagnosis—every point is fully itemized.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
                    03. Rule-Based Recommendations
                  </h3>
                  <BookOpen className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Receive practical habit prompts shaped directly by your latest logs—whether social scrolling spikes, gaming stretches late, or you hit a consistent study streak.
                </p>
              </div>

              <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col sm:flex-row sm:items-center gap-6 justify-between">
                <div className="max-w-lg">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
                      04. Full History, Editing & Safe Controls
                    </h3>
                    <SlidersHorizontal className="w-5 h-5 text-pink-600 dark:text-pink-400 shrink-0" />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Search, filter by date range, sort, edit duplicate entries, delete with confirmation, export CSV/JSON, and switch seamlessly between light and dark themes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/history' : '/register')}
                  className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Start Logging
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Built for Indian Colleges */}
        <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 py-20">
          <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
                <SafeImage
                  src={CAMPUS_IMG}
                  alt="Four smiling Indian college students walking along a sunlit green university campus walkway"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Built for Campuses Across India
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                More time present on campus. Less time lost in infinite feeds.
              </h2>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                HA DigitalWell starts with local student life in mind—defaulting to Madanapalle, Andhra Pradesh with pre-loaded colleges across Annamayya District, Andhra Pradesh, and every state and union territory in India.
              </p>
              <div className="mt-8 grid sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <p className="font-[var(--font-mono)] text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                    314+
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Curated colleges including Madanapalle & AP
                  </p>
                </div>
                <div>
                  <p className="font-[var(--font-mono)] text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                    310
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Cities with automatic state matching
                  </p>
                </div>
                <div>
                  <p className="font-[var(--font-mono)] text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                    36
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    All 28 states & 8 union territories covered
                  </p>
                </div>
              </div>
              <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                Don't see your college? Type your exact college name directly during sign-up or profile editing.
              </p>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-t border-slate-200 dark:border-slate-800 max-w-7xl mx-auto px-6 py-20">
          <div className="grid lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                <SafeImage
                  src={ROUTINE_IMG}
                  alt="Calm university library study desk in morning light"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                How It Works
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Four simple steps to stronger digital discipline.
              </h2>

              <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {[
                  {
                    step: '01',
                    title: 'Create your student account',
                    desc: 'Sign up with your name, email, WhatsApp number, college, and your own custom password. All accounts are stored securely and separately.',
                  },
                  {
                    step: '02',
                    title: 'Log daily screen time or import CSV',
                    desc: 'Record hours across six categories and individual apps in under a minute. Totals, study ratios, and risk warnings calculate immediately.',
                  },
                  {
                    step: '03',
                    title: 'Run focus sessions & review trends',
                    desc: 'Use Focus Studio timers during revision, inspect your 0–100 Wellbeing Score, and compare weekly or 90-day progress charts.',
                  },
                  {
                    step: '04',
                    title: 'Share summaries & stay accountable',
                    desc: 'Send per-app reports via Email or WhatsApp, invite classmates using the Share App QR poster, or print your Gold Discipline Certificate.',
                  },
                ].map((row) => (
                  <div key={row.step} className="py-5 flex gap-5">
                    <span className="font-[var(--font-mono)] text-sm font-semibold text-indigo-600 dark:text-cyan-400 tabular-nums shrink-0 pt-0.5">
                      {row.step}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                        {row.title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {row.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Wellbeing & Privacy Section */}
        <section id="wellbeing" className="border-t border-slate-200 dark:border-slate-800 bg-slate-950 text-white">
          <div className="max-w-7xl mx-auto px-6 py-20 grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-cyan-400">
                Privacy & Awareness
              </p>
              <h2 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight text-balance">
                Your Digital Habits. Your Better Future.
              </h2>
              <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-xl">
                Healthy screen habits never start with invasive surveillance. HA DigitalWell relies strictly on information you choose to enter, protecting every session with hashed passwords, CSRF verification, and user-scoped SQL queries.
              </p>
              <div className="mt-6 flex items-center gap-3 text-sm text-slate-200">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Voluntary self-reporting only · Export or delete your records anytime</span>
              </div>
              <div className="mt-8 flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-slate-950 bg-white hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {user ? 'Open Dashboard' : 'Create Student Account'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-800 aspect-video bg-slate-900">
                <SafeImage
                  src={BALANCE_IMG}
                  alt="Translucent architectural glass prisms refracting violet, blue, and cyan light"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Student Offers + Comparison Table */}
        <section id="offers" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Student Membership Offers
              </p>
              <h2 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Start free. Upgrade anytime for deeper focus & auto-alerts.
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Simple one-time student pricing with zero hidden fees. Unlock automatic Email & WhatsApp reports, Exam Sprint timers, custom safety limits, and Gold certificates.
              </p>
            </div>

            <div className="mt-10 grid md:grid-cols-3 gap-6 items-stretch">
              {[
                {
                  label: 'Premium · 1 Month Offer',
                  price: '₹99',
                  period: '/ month',
                  desc: 'Automated daily Email & WhatsApp reports, 90-day analytics, custom category limits, and Focus Studio presets.',
                  highlight: false,
                  cta: 'Start 1 Month · ₹99',
                },
                {
                  label: 'Premium · 3 Months Offer',
                  price: '₹299',
                  period: '/ 3 months',
                  desc: 'Built for a full exam semester with continuous 90-day trends, priority betting-app guardrails, and 50m/90m sprint timers.',
                  highlight: true,
                  cta: 'Get 3 Months · ₹299',
                },
                {
                  label: 'Gold Annual Pass · Best Value',
                  price: '₹999',
                  period: '/ year',
                  desc: 'Save ₹189 vs monthly. Everything in Premium plus trusted parent/mentor safety alerts and printable Gold discipline certificate.',
                  highlight: false,
                  gold: true,
                  cta: 'Go Gold · ₹999/yr',
                },
              ].map((offer) => (
                <div
                  key={offer.label}
                  className={`rounded-2xl p-7 flex flex-col justify-between border ${
                    offer.gold
                      ? 'bg-slate-950 text-white border-amber-500/70'
                      : offer.highlight
                      ? 'bg-slate-50 dark:bg-slate-900 border-indigo-600 dark:border-cyan-500'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        offer.gold
                          ? 'text-amber-400'
                          : 'text-indigo-600 dark:text-cyan-400'
                      }`}
                    >
                      {offer.label}
                    </p>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span
                        className={`font-[var(--font-mono)] text-4xl font-bold tabular-nums ${
                          offer.gold ? 'text-white' : 'text-slate-950 dark:text-white'
                        }`}
                      >
                        {offer.price}
                      </span>
                      <span className={`text-xs ${offer.gold ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                        {offer.period}
                      </span>
                    </div>
                    <p
                      className={`mt-4 text-sm leading-relaxed ${
                        offer.gold ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {offer.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(user ? '/plans' : '/register')}
                    className={`mt-7 w-full py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      offer.gold
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : offer.highlight
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {offer.cta}
                  </button>
                </div>
              ))}
            </div>

            {/* Plan Comparison Table */}
            <div className="mt-14 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-4 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Compare Features
                    </th>
                    <th className="py-4 px-5 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      Free (₹0)
                    </th>
                    <th className="py-4 px-5 text-center text-xs font-semibold text-indigo-600 dark:text-cyan-400 whitespace-nowrap">
                      Premium (₹99 / ₹299)
                    </th>
                    <th className="py-4 px-5 text-center text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                      Gold Annual (₹999)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="bg-white dark:bg-[#0B1120]">
                      <td className="py-3.5 px-5 text-sm text-slate-800 dark:text-slate-200">
                        {row.feature}
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <ComparisonCell value={row.free} />
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <ComparisonCell value={row.premium} />
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <ComparisonCell value={row.gold} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Interactive FAQ */}
        <section id="faq" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 py-20">
          <div className="max-w-4xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-cyan-400">
                Frequently Asked Questions
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Clear answers before you sign up.
              </h2>
            </div>

            <div className="mt-10 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md"
                    >
                      <span className="text-base font-semibold text-slate-950 dark:text-white">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] py-16">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Ready to understand your screen time better?
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Create your free student account in under a minute, or share HA DigitalWell with classmates and study groups.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate(user ? '/dashboard' : '/register')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{user ? 'Open Dashboard' : 'Create Free Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                <span>Share With Friends</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120]">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <BrandLogo />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Take Control of Your Screen. Take Control of Your Life.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <a href="#tour" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              App Tour
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share App</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </div>
      </footer>

      <ShareAppModal open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
