import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setCsrfToken } from '../lib/api';
import { captureEntrySource } from '../lib/entrySource';
import type { User } from '../types';

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  path: string;
  theme: 'light' | 'dark';
  navigate: (to: string, options?: { replace?: boolean }) => void;
  setTheme: (next: 'light' | 'dark', persistToServer?: boolean) => Promise<void>;
  toggleTheme: () => Promise<void>;
  applyAuthSession: (user: User, csrfToken: string) => void;
  refreshUser: (nextUser: User) => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeClass(theme: 'light' | 'dark') {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function readStoredTheme(): 'light' | 'dark' {
  try {
    return window.localStorage.getItem('ha_dw_theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function writeStoredTheme(next: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem('ha_dw_theme', next);
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [theme, setThemeState] = useState<'light' | 'dark'>(readStoredTheme);

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  useEffect(() => {
    captureEntrySource();
    const onPopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ user: User | null; csrfToken: string | null }>('/api/auth/me');
        if (!active) return;
        setCsrfToken(res.csrfToken);
        setUser(res.user);
        if (res.user) {
          setThemeState(res.user.theme_preference);
          writeStoredTheme(res.user.theme_preference);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setCsrfToken(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const nextPath = to.split('?')[0].split('#')[0] || '/';
    if (options?.replace) {
      window.history.replaceState({}, '', to);
    } else {
      window.history.pushState({}, '', to);
    }
    setPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const setTheme = useCallback(
    async (next: 'light' | 'dark', persistToServer = true) => {
      setThemeState(next);
      writeStoredTheme(next);
      applyThemeClass(next);
      if (persistToServer && user) {
        try {
          const res = await apiRequest<{ user: User }>('/api/settings', {
            method: 'PUT',
            body: { theme_preference: next },
          });
          setUser(res.user);
        } catch {
          // Keep visual preference applied even if offline briefly
        }
      }
    },
    [user]
  );

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    await setTheme(next, Boolean(user));
  }, [setTheme, theme, user]);

  const applyAuthSession = useCallback((nextUser: User, csrfToken: string) => {
    setCsrfToken(csrfToken);
    setUser(nextUser);
    setThemeState(nextUser.theme_preference);
    writeStoredTheme(nextUser.theme_preference);
  }, []);

  const refreshUser = useCallback((nextUser: User) => {
    setUser(nextUser);
    setThemeState(nextUser.theme_preference);
    writeStoredTheme(nextUser.theme_preference);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed to clear client state regardless
    }
    setCsrfToken(null);
    setUser(null);
    navigate('/');
  }, [navigate]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        path,
        theme,
        navigate,
        setTheme,
        toggleTheme,
        applyAuthSession,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
