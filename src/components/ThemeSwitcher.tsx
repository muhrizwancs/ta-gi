import React from 'react';
import { ThemeMode, getSystemPrefersDark, resolveEffectiveTheme } from '../utils/theme';

interface ThemeSwitcherProps {
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  variant?: 'header' | 'surface' | 'full';
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  themeMode,
  onChangeTheme,
  variant = 'surface',
}) => {
  const effectiveTheme = resolveEffectiveTheme(themeMode, getSystemPrefersDark());
  const isDark = effectiveTheme === 'dark';
  const nextMode: ThemeMode = isDark ? 'light' : 'dark';
  const toggleLabel = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  const handleToggle = () => {
    onChangeTheme(nextMode);
  };

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={handleToggle}
        data-testid="theme-toggle-button"
        aria-label={toggleLabel}
        title={toggleLabel}
        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
      >
        <span className="flex items-center space-x-2">
          <span aria-hidden="true" className="text-base leading-none">{isDark ? '🌙' : '☀️'}</span>
          <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
        </span>
        <span className="text-[11px] font-medium text-[#0b7d7c] dark:text-teal-300">
          {isDark ? 'Turn Light' : 'Turn Dark'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      data-testid="theme-toggle-button"
      aria-label={toggleLabel}
      title={toggleLabel}
      className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border text-lg leading-none transition cursor-pointer ${
        variant === 'header'
          ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 shadow-xs'
      }`}
    >
      <span aria-hidden="true">{isDark ? '🌙' : '☀️'}</span>
    </button>
  );
};
