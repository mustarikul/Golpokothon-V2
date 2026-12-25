import React from 'react';
import { BookMarked, Compass, Library, Moon, Settings, Sun } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import { haptics } from '../utils/haptics';
import { GolpokothonMark } from './ExpressiveShapes';

export type AppRoute = 'discover' | 'writers' | 'library' | 'settings';

const NAV_ITEMS: Array<{
  id: AppRoute;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'discover', label: 'Discover', Icon: Compass },
  { id: 'writers', label: 'Explore', Icon: BookMarked },
  { id: 'library', label: 'Library', Icon: Library },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export const DesktopNavRail: React.FC<{
  route: AppRoute;
  onSelect: (route: AppRoute) => void;
  isDark: boolean;
  onToggleTheme: () => void;
}> = ({ route, onSelect, isDark, onToggleTheme }) => {
  const phoneMode = usePhoneMode();
  if (phoneMode) return null;
  return (
    <aside
      className="hidden lg:flex flex-col items-center justify-between w-[88px] py-5 shrink-0 z-20"
      style={{
        backgroundColor: 'var(--md-surface-container-low)',
        borderRight: '1px solid color-mix(in srgb, var(--md-outline-variant) 55%, transparent)',
      }}
      aria-label="Primary navigation"
    >
      {/* Brand mark */}
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          onSelect('discover');
        }}
        title="Golpokothon"
        aria-label="Golpokothon Home"
        className="w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer m3-morph-btn"
        style={{ backgroundColor: 'var(--md-primary-container)' }}
      >
        <GolpokothonMark
          className="w-8 h-8"
          bgColor="var(--md-primary)"
          barColor="var(--md-on-primary)"
        />
      </button>

      {/* Destinations */}
      <nav className="flex flex-col items-center gap-3 w-full px-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = route === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                haptics.tick();
                onSelect(id);
              }}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-1.5 w-full py-1 cursor-pointer group"
            >
              <span
                className="flex items-center justify-center w-14 h-9 m3-spring"
                style={{
                  borderRadius: active ? '9999px' : '14px',
                  backgroundColor: active
                    ? 'var(--md-secondary-container)'
                    : 'transparent',
                  color: active
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                }}
              >
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-105' : 'group-hover:scale-110'}`}
                />
              </span>
              <span
                className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap"
                style={{
                  color: active ? 'var(--md-on-surface)' : 'var(--md-on-surface-variant)',
                }}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Quick light/dark toggle */}
      <button
        type="button"
        onClick={() => {
          haptics.toggle(!isDark);
          onToggleTheme();
        }}
        title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer m3-morph-btn"
        style={{
          backgroundColor: 'var(--md-surface-container-high)',
          color: 'var(--md-on-surface-variant)',
        }}
      >
        {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>
    </aside>
  );
};

export const MobileFloatingNav: React.FC<{
  route: AppRoute;
  onSelect: (route: AppRoute) => void;
}> = ({ route, onSelect }) => {
  const phoneMode = usePhoneMode();
  return (
    <nav
      className={`${phoneMode ? 'flex' : 'lg:hidden flex'} items-center justify-around mx-auto w-full max-w-sm h-14 px-2 rounded-full shadow-lg`}
      style={{
        backgroundColor: 'color-mix(in srgb, var(--md-surface-container-high) 94%, transparent)',
        backdropFilter: 'blur(14px)',
        border: '1px solid color-mix(in srgb, var(--md-outline-variant) 45%, transparent)',
      }}
      aria-label="Primary navigation"
    >
      {NAV_ITEMS.map(({ id, label, Icon }) => {
        const active = route === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              haptics.tick();
              onSelect(id);
            }}
            aria-current={active ? 'page' : undefined}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3 m3-spring cursor-pointer whitespace-nowrap min-w-[44px]"
            style={{
              borderRadius: '9999px',
              backgroundColor: active ? 'var(--md-primary)' : 'transparent',
              color: active ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
            }}
          >
            <Icon className="w-[18px] h-[18px] shrink-0" />
            {active && <span className="text-xs font-semibold leading-none">{label}</span>}
          </button>
        );
      })}
    </nav>
  );
};
