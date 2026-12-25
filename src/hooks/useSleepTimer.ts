import { useCallback, useEffect, useRef, useState } from 'react';

export type SleepTimerMode = 'off' | 'duration' | 'endOfEpisode' | 'endOfQueue';

const FADE_PREF_KEY = 'gk_sleep_fade';
const FADE_WINDOW_SEC = 30;

export function formatSleepBadge(mode: SleepTimerMode, remainingSec: number): string | null {
  if (mode === 'off') return null;
  if (mode === 'endOfEpisode') return 'End ep';
  if (mode === 'endOfQueue') return 'End series';
  const s = Math.max(0, Math.ceil(remainingSec));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function useSleepTimer(opts: {
  playing: boolean;
  onPause: () => void;
  onSetVolume: (vol: number) => void;
  onNotify: (msg: string) => void;
  onTrackEndedRef: React.MutableRefObject<((isLastInQueue: boolean) => boolean) | null>;
}) {
  const { playing, onPause, onSetVolume, onNotify, onTrackEndedRef } = opts;

  const [mode, setMode] = useState<SleepTimerMode>('off');
  const [remainingSec, setRemainingSec] = useState(0);
  const [fadeOut, setFadeOutState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(FADE_PREF_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const endAtRef = useRef<number | null>(null);
  const modeRef = useRef<SleepTimerMode>('off');
  const fadeRef = useRef(fadeOut);
  const playingRef = useRef(playing);

  modeRef.current = mode;
  fadeRef.current = fadeOut;
  playingRef.current = playing;

  const setFadeOut = useCallback((on: boolean) => {
    setFadeOutState(on);
    try {
      window.localStorage.setItem(FADE_PREF_KEY, on ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const cancel = useCallback(
    (silent = false) => {
      endAtRef.current = null;
      setMode('off');
      setRemainingSec(0);
      onSetVolume(1);
      if (!silent) onNotify('Sleep timer off');
    },
    [onNotify, onSetVolume],
  );

  const startMinutes = useCallback(
    (minutes: number) => {
      const secs = Math.max(60, Math.round(minutes * 60));
      endAtRef.current = Date.now() + secs * 1000;
      setMode('duration');
      setRemainingSec(secs);
      onSetVolume(1);
      onNotify(`Sleep timer set for ${minutes} min`);
    },
    [onNotify, onSetVolume],
  );

  const extendMinutes = useCallback(
    (minutes: number) => {
      if (modeRef.current !== 'duration' || !endAtRef.current) {
        startMinutes(minutes);
        return;
      }
      endAtRef.current += minutes * 60 * 1000;
      const nextSec = Math.max(1, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setRemainingSec(nextSec);
      onSetVolume(1);
      onNotify(`Added ${minutes} min`);
    },
    [onNotify, onSetVolume, startMinutes],
  );

  const setEndMode = useCallback(
    (nextMode: 'endOfEpisode' | 'endOfQueue') => {
      endAtRef.current = null;
      setMode(nextMode);
      setRemainingSec(0);
      onSetVolume(1);
      onNotify(
        nextMode === 'endOfEpisode'
          ? 'Sleep at end of episode'
          : 'Sleep at end of series',
      );
    },
    [onNotify, onSetVolume],
  );

  // Intercept track end for 'endOfEpisode' / 'endOfQueue'
  useEffect(() => {
    onTrackEndedRef.current = (isLastInQueue: boolean) => {
      if (modeRef.current === 'endOfEpisode') {
        endAtRef.current = null;
        setMode('off');
        setRemainingSec(0);
        onSetVolume(1);
        onNotify('Sleep timer paused playback');
        return true;
      }
      if (modeRef.current === 'endOfQueue' && isLastInQueue) {
        endAtRef.current = null;
        setMode('off');
        setRemainingSec(0);
        onSetVolume(1);
        onNotify('Series ended — sleep timer paused');
        return true;
      }
      return false;
    };
    return () => {
      onTrackEndedRef.current = null;
    };
  }, [onNotify, onSetVolume, onTrackEndedRef]);

  // Countdown tick + gentle fade-out over the last 30 seconds
  useEffect(() => {
    if (mode !== 'duration') return;
    const id = window.setInterval(() => {
      if (!endAtRef.current) return;
      const leftMs = endAtRef.current - Date.now();
      const leftSec = Math.max(0, leftMs / 1000);
      setRemainingSec(Math.ceil(leftSec));

      if (leftMs <= 0) {
        endAtRef.current = null;
        setMode('off');
        setRemainingSec(0);
        onPause();
        // Restore volume cleanly right after pausing so next play starts at normal level
        window.setTimeout(() => onSetVolume(1), 150);
        onNotify('Sleep timer paused playback');
        return;
      }

      if (fadeRef.current && playingRef.current && leftSec <= FADE_WINDOW_SEC) {
        const vol = Math.max(0.05, Math.min(1, leftSec / FADE_WINDOW_SEC));
        onSetVolume(vol);
      } else {
        onSetVolume(1);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [mode, onNotify, onPause, onSetVolume]);

  return {
    mode,
    remainingSec,
    fadeOut,
    active: mode !== 'off',
    badgeLabel: formatSleepBadge(mode, remainingSec),
    startMinutes,
    extendMinutes,
    setEndMode,
    setFadeOut,
    cancel,
  };
}
