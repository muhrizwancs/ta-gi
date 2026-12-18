import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../utils/theme';

interface ThemeSwitcherProps {
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  variant?: 'header' | 'surface' | 'full';
}

const OPTIONS: Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  themeMode,
  onChangeTheme,
  variant = 'surface',
}) => {
  const wrapperClass =
    variant === 'header'
      ? 'inline-flex items-center rounded-lg bg-white/10 p-0.5 border border-white/15'
      : variant === 'full'
      ? 'grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700'
      : 'inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700';

  return (
    <div role="group" aria-label="Color theme" className={wrapperClass}>
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = themeMode === opt.id;
        const btnClass =
          variant === 'header'
            ? active
              ? 'bg-[#0b7d7c] text-white shadow-xs'
              : 'text-slate-200 hover:text-white hover:bg-white/10'
            : active
            ? 'bg-white dark:bg-slate-950 text-[#262467] dark:text-teal-300 shadow-xs'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white';

        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChangeTheme(opt.id)}
            aria-pressed={active}
            title={`${opt.label} theme`}
            className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition whitespace-nowrap ${btnClass}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
