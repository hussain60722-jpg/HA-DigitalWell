import { useState, type FormEvent } from 'react';
import { Loader2, Save, Shield } from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { CollegePicker } from '../components/CollegePicker';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest } from '../lib/api';
import type { User } from '../types';

export function ProfilePage() {
  const { user, refreshUser } = useApp();
  const { notify } = useFeedback();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [college, setCollege] = useState({
    college_name: user?.college_name ?? '',
    city: user?.city ?? '',
    state: user?.state ?? '',
  });
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(user?.phone_whatsapp ?? '');
  const [preferredChannel, setPreferredChannel] = useState<'email' | 'whatsapp' | 'both'>(
    user?.preferred_channel ?? 'email'
  );
  const [alertsConsent, setAlertsConsent] = useState(user?.alerts_consent ?? true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: User; message: string }>('/api/profile', {
        method: 'PUT',
        body: {
          full_name: fullName,
          email,
          college_name: college.college_name,
          city: college.city,
          state: college.state,
          phone_whatsapp: phoneWhatsapp,
          preferred_channel: preferredChannel,
          alerts_consent: alertsConsent,
        },
      });
      refreshUser(res.user);
      notify(res.message, 'success');
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setSavingPassword(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/profile/password', {
        method: 'PUT',
        body: {
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify(res.message, 'success');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Unable to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const createdDate = user?.created_at
    ? new Date(user.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

  return (
    <DashboardShell sectionLabel="Account" title="Student Profile">
      <div className="max-w-3xl space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <div className="pb-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Personal Information & College
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Member since {createdDate}
              {user?.role === 'admin' ? ' · Creator Admin' : ''}
            </p>
          </div>

          {profileError && (
            <div className="mt-5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {profileError}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="mt-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Email address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                <label htmlFor="profile-whatsapp" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  WhatsApp number
                </label>
                <input
                  id="profile-whatsapp"
                  type="tel"
                  value={phoneWhatsapp}
                  onChange={(e) => setPhoneWhatsapp(e.target.value)}
                  placeholder="9876543210 or +91..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="profile-channel" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Preferred report channel
                </label>
                <select
                  id="profile-channel"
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

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={alertsConsent}
                onChange={(e) => setAlertsConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
              />
              <span>
                Allow automated wellbeing alert emails/WhatsApp messages when betting-app usage is logged.
              </span>
            </label>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Profile
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <div className="flex items-center gap-2.5 pb-5 border-b border-slate-100 dark:border-slate-800">
            <Shield className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Change Password
            </h2>
          </div>

          {passwordError && (
            <div className="mt-5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {passwordError}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="current-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Current password
              </label>
              <input
                id="current-password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="confirm-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose any password you prefer (up to 128 characters). Updating your password signs out other active sessions.
            </p>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
                Update Password
              </button>
            </div>
          </form>
        </section>
      </div>
    </DashboardShell>
  );
}
