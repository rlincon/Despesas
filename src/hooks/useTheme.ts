import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

const THEME_KEY = 'clarafluxo_theme';
const PRIVACY_KEY = 'clarafluxo_hide_values';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function readInitialHideValues(): boolean {
  try {
    return localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    return false;
  }
}

export function useAppPreferences() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [hideValues, setHideValues] = useState<boolean>(readInitialHideValues);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(PRIVACY_KEY, hideValues ? '1' : '0');
    } catch {
      // ignore
    }
  }, [hideValues]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleHideValues = useCallback(() => {
    setHideValues((prev) => !prev);
  }, []);

  return { theme, toggleTheme, hideValues, toggleHideValues };
}
