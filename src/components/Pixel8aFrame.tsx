import React, { useEffect, useState } from 'react';
import { Maximize2, Smartphone, Wifi } from 'lucide-react';
import { PhoneModeProvider } from '../context/PhoneContext';
import { haptics } from '../utils/haptics';

const PREF_KEY = 'gk_preview_mode';

function useClockTime(): string {
  const [label, setLabel] = useState(() => {
    const d = new Date();
    return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setLabel(`${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`);
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);
  return label;
}

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

export const Pixel8aFrame: React.FC<{
  isDark: boolean;
  children: React.ReactNode;
}> = ({ isDark, children }) => {
  const { w, h } = useViewportSize();
  const clock = useClockTime();
  const isWideHost = w >= 540;

  const [mode, setModeState] = useState<'pixel8a' | 'full'>(() => {
    try {
      const v = window.localStorage.getItem(PREF_KEY);
      return v === 'full' ? 'full' : 'pixel8a';
    } catch {
      return 'pixel8a';
    }
  });

  const setMode = (next: 'pixel8a' | 'full') => {
    setModeState(next);
    try {
      window.localStorage.setItem(PREF_KEY, next);
    } catch {
      // ignore
    }
  };

  // On actual phones (< 540px wide), always render edge-to-edge without any bezel.
  if (!isWideHost) {
    return (
      <PhoneModeProvider value={true}>
        <div
          className="h-[100dvh] w-screen overflow-hidden relative flex flex-col"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
            paddingRight: 'env(safe-area-inset-right)',
            backgroundColor: 'var(--md-background)',
            color: 'var(--md-on-background)',
          }}
        >
          {children}
        </div>
      </PhoneModeProvider>
    );
  }

  // Full width desktop preview mode
  if (mode === 'full') {
    return (
      <PhoneModeProvider value={false}>
        <div className="h-screen w-screen overflow-hidden relative flex">
          {children}
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setMode('pixel8a');
            }}
            title="Switch to Pixel 8a preview (412×915)"
            className="fixed top-3.5 right-4 z-[80] inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-xs font-semibold shadow-md cursor-pointer m3-morph-btn"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--md-surface-container-highest) 92%, transparent)',
              color: 'var(--md-on-surface)',
              border: '1px solid color-mix(in srgb, var(--md-outline-variant) 55%, transparent)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Pixel 8a</span>
          </button>
        </div>
      </PhoneModeProvider>
    );
  }

  // Authentic Pixel 8a preview mode: 412 × 915 logical viewport scaled gracefully only if host height is short
  const bezelPad = 12;
  const maxInnerH = Math.min(915, Math.max(600, h - 76 - bezelPad * 2));

  return (
    <PhoneModeProvider value={true}>
      <div
        className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center gap-3 px-4 select-none"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 90% 80% at 50% 0%, #1d1e2e 0%, #0b0b10 70%)'
            : 'radial-gradient(ellipse 90% 80% at 50% 0%, #e6e4f4 0%, #d5d2e3 75%)',
        }}
      >
        {/* Minimal floating preview switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full shadow-sm"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)',
            backdropFilter: 'blur(12px)',
            color: isDark ? '#e6e4f0' : '#1b1b24',
          }}
        >
          <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <Smartphone className="w-3 h-3" />
            Pixel 8a · 412×915
          </span>
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setMode('full');
            }}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] font-semibold cursor-pointer opacity-75 hover:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-3 h-3" />
            Full width
          </button>
        </div>

        {/* Pixel 8a Hardware Frame */}
        <div
          className="relative rounded-[48px] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.48)] shrink-0"
          style={{
            padding: bezelPad,
            background: 'linear-gradient(155deg, #27282c 0%, #15161a 45%, #1d1e22 100%)',
            boxShadow: isDark
              ? '0 28px 75px -16px rgba(0,0,0,0.78), inset 0 0 0 1px rgba(255,255,255,0.14)'
              : '0 26px 64px -16px rgba(24,24,48,0.42), inset 0 0 0 1px rgba(255,255,255,0.2)',
          }}
        >
          {/* Side hardware buttons (Power & Volume) */}
          <div
            aria-hidden="true"
            className="absolute -right-[3px] top-[156px] w-[3px] h-11 rounded-r-full"
            style={{ backgroundColor: '#2d2e34' }}
          />
          <div
            aria-hidden="true"
            className="absolute -right-[3px] top-[224px] w-[3px] h-20 rounded-r-full"
            style={{ backgroundColor: '#2d2e34' }}
          />

          {/* 412px wide Pixel 8a screen viewport */}
          <div
            className="relative overflow-hidden rounded-[36px] flex flex-col select-text"
            style={{
              width: 412,
              height: maxInnerH,
              backgroundColor: 'var(--md-background)',
              color: 'var(--md-on-background)',
            }}
          >
            {/* Pixel 8a Status Bar + Center Punch-Hole Camera */}
            <div
              aria-hidden="true"
              className="shrink-0 h-9 px-6 flex items-center justify-between text-[12px] font-semibold relative z-40"
              style={{
                backgroundColor: 'var(--md-background)',
                color: 'var(--md-on-background)',
              }}
            >
              <span className="tabular-nums opacity-85">{clock}</span>
              <span
                className="w-3.5 h-3.5 rounded-full bg-[#09090b] absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.08)]"
              />
              <span className="inline-flex items-center gap-1.5 opacity-85">
                <Wifi className="w-3.5 h-3.5" />
                <span className="inline-flex items-center gap-0.5">
                  <span className="w-4 h-2.5 rounded-[3px] border border-current relative inline-flex items-center p-[1px]">
                    <span className="h-full w-[82%] rounded-[1px] bg-current" />
                  </span>
                </span>
              </span>
            </div>

            {/* App Content Stage (all fixed-like overlays use absolute inset-0 inside here) */}
            <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
              {children}
            </div>

            {/* Android Gesture Navigation Pill Bar */}
            <div
              aria-hidden="true"
              className="shrink-0 h-5 flex items-center justify-center relative z-40"
              style={{ backgroundColor: 'var(--md-background)' }}
            >
              <span
                className="w-28 h-1 rounded-full opacity-35"
                style={{ backgroundColor: 'var(--md-on-background)' }}
              />
            </div>
          </div>
        </div>
      </div>
    </PhoneModeProvider>
  );
};
