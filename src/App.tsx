/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './components/AppContext';
import { FeedbackProvider } from './components/ToastAndConfirm';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsageFormPage } from './pages/UsageFormPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { HistoryPage } from './pages/HistoryPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { PlansPage } from './pages/PlansPage';
import { FocusStudioPage } from './pages/FocusStudioPage';

function RouterView() {
  const { user, authLoading, path, navigate } = useApp();

  const editMatch = path.match(/^\/edit-usage\/(\d+)$/);
  const isPrivateRoute =
    path === '/dashboard' ||
    path === '/add-usage' ||
    path === '/analytics' ||
    path === '/history' ||
    path === '/focus' ||
    path === '/plans' ||
    path === '/profile' ||
    path === '/settings' ||
    path === '/admin' ||
    Boolean(editMatch);

  useEffect(() => {
    if (authLoading) return;
    if (isPrivateRoute && !user) {
      navigate('/login', { replace: true });
    } else if (path === '/admin' && user && user.role !== 'admin') {
      navigate('/dashboard', { replace: true });
    } else if ((path === '/login' || path === '/register') && user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [authLoading, isPrivateRoute, navigate, path, user]);

  if (authLoading && isPrivateRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Loading your workspace...</span>
        </div>
      </div>
    );
  }

  if (path === '/register') return user ? null : <RegisterPage />;
  if (path === '/login') return user ? null : <LoginPage />;
  if (path === '/dashboard') return user ? <DashboardPage /> : null;
  if (path === '/add-usage') return user ? <UsageFormPage /> : null;
  if (editMatch) return user ? <UsageFormPage editId={Number(editMatch[1])} /> : null;
  if (path === '/analytics') return user ? <AnalyticsPage /> : null;
  if (path === '/history') return user ? <HistoryPage /> : null;
  if (path === '/focus') return user ? <FocusStudioPage /> : null;
  if (path === '/plans') return user ? <PlansPage /> : null;
  if (path === '/profile') return user ? <ProfilePage /> : null;
  if (path === '/settings') return user ? <SettingsPage /> : null;
  if (path === '/admin') return user?.role === 'admin' ? <AdminDashboardPage /> : null;

  return <LandingPage />;
}

export default function App() {
  return (
    <FeedbackProvider>
      <AppProvider>
        <RouterView />
      </AppProvider>
    </FeedbackProvider>
  );
}
