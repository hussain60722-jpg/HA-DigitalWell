import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { CollegePicker } from '../components/CollegePicker';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest } from '../lib/api';
import { getEntrySource } from '../lib/entrySource';
import { DEFAULT_LOCATION } from '../data/indianColleges';
import type { User } from '../types';

export function RegisterPage() {
  const { navigate, applyAuthSession } = useApp();
  const { notify } = useFeedback();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<'email' | 'whatsapp' | 'both'>('both');
  const [alertsConsent, setAlertsConsent] = useState(true);
  const [college, setCollege] = useState({
    college_name: '',
    city: DEFAULT_LOCATION.city as string,
    state: DEFAULT_LOCATION.state as string,
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSession, setCreatedSession] = useState<{
    user: User;
    csrfToken: string;
  } | null>(null);

  const continueBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (createdSession) {
      continueBtnRef.current?.focus();
    }
  }, [createdSession]);

  const strengthTip =
    password.length === 0
      ? null
      : password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password)
      ? { text: 'Strong password', tone: 'text-emerald-600 dark:text-emerald-400' }
      : {
          text: 'Your choice is saved securely. Tip: mixing letters and numbers makes it harder to guess.',
          tone: 'text-slate-500 dark:text-slate-400',
        };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!college.college_name.trim()) {
      setError('Please select or enter your college name.');
      return;
    }
    if (!password) {
      setError('Please create a password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: User; csrfToken: string; message: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: {
            full_name: fullName,
            email,
            phone_whatsapp: phoneWhatsapp,
            preferred_channel: preferredChannel,
            alerts_consent: alertsConsent,
            college_name: college.college_name,
            city: college.city,
            state: college.state,
            password,
            confirm_password: confirmPassword,
            entry_source: getEntrySource(),
          },
        }
      );
      setCreatedSession({ user: res.user, csrfToken: res.csrfToken });
      notify('Successfully created your account.', 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create account right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinue = () => {
    if (!createdSession) return;
    applyAuthSession(createdSession.user, createdSession.csrfToken);
    navigate(createdSession.user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] flex flex-col justify-between px-4 py-8">
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <button type="button" onClick={() => navigate('/')} className="focus-visible:outline-none">
          <BrandLogo />
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>
      </div>

      {createdSession ? (
        <div className="max-w-md w-full mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center page-enter">
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Successfully created the account
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Welcome to HA DigitalWell,{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {createdSession.user.full_name}
            </span>
            . Your account is ready with your own password.
          </p>

          <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 text-left space-y-2 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Name</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {createdSession.user.full_name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Email</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {createdSession.user.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">College</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {createdSession.user.college_name}
              </span>
            </div>
            {(createdSession.user.city || createdSession.user.state) && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Location</span>
                <span className="font-medium text-slate-900 dark:text-white truncate">
                  {[createdSession.user.city, createdSession.user.state].filter(Boolean).join(', ')}
                </span>
              </div>
            )}
            {createdSession.user.role === 'admin' && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Role</span>
                <span className="font-semibold text-indigo-600 dark:text-cyan-400">
                  Creator Admin
                </span>
              </div>
            )}
          </div>

          <button
            ref={continueBtnRef}
            type="button"
            onClick={handleContinue}
            className="w-full mt-6 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            {createdSession.user.role === 'admin' ? 'Open Creator Dashboard' : 'Go to Dashboard'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="max-w-lg w-full mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Create your student account
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Choose your own password and pick your Indian college to auto-fill its location.
          </p>

          {error && (
            <div className="mt-5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="full-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Full name
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Amina Rahman"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="register-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Student email
                </label>
                <input
                  id="register-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@college.edu"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <CollegePicker
              collegeName={college.college_name}
              city={college.city}
              state={college.state}
              onChange={setCollege}
            />

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="whatsapp-number" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  WhatsApp number <span className="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  value={phoneWhatsapp}
                  onChange={(e) => setPhoneWhatsapp(e.target.value)}
                  placeholder="9876543210 or +91..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="preferred-channel" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Report delivery
                </label>
                <select
                  id="preferred-channel"
                  value={preferredChannel}
                  onChange={(e) =>
                    setPreferredChannel(e.target.value as 'email' | 'whatsapp' | 'both')
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="both">Email & WhatsApp</option>
                  <option value="email">Email only</option>
                  <option value="whatsapp">WhatsApp only</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="register-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create your own password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {strengthTip && (
              <p className={`text-xs leading-snug ${strengthTip.tone}`}>{strengthTip.text}</p>
            )}

            <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={alertsConsent}
                onChange={(e) => setAlertsConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
              />
              <span>
                Allow HA DigitalWell to share my voluntarily logged screen-time summary and supportive betting-risk alerts with the platform creator and my chosen Email/WhatsApp.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
            >
              Student Login
            </button>
          </p>
        </div>
      )}

      <p className="text-center text-xs text-slate-500 dark:text-slate-500">
        Your Digital Habits. Your Better Future.
      </p>
    </div>
  );
}
