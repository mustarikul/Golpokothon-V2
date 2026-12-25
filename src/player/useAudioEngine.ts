import { useCallback, useEffect, useRef, useState } from 'react';
import { displayTitle, storyByline } from '../data/stories';
import { idbLibrary, prefs } from '../data/storage';

export interface QueueTrack {
  id: string;
  title: string;
  channel: string;
  playlist: string | null;
  playlistUrl: string | null;
  durationSec: number;
  thumb: string | null;
  isLocal: boolean;
}

export interface PlayerUiState {
  id: string | null;
  playing: boolean;
  buffering: boolean;
  durationMs: number;
  positionMs: number;
  speed: number;
  hasPrev: boolean;
  hasNext: boolean;
  mode: 'local' | 'youtube' | 'idle';
  error: string | null;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

export function useAudioEngine(
  onProgressBump: () => void,
  onTrackEndedRef?: React.MutableRefObject<((isLastInQueue: boolean) => boolean) | null>,
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef(false);
  const objectUrlRef = useRef<string | null>(null);

  const queueRef = useRef<QueueTrack[]>([]);
  const indexRef = useRef(-1);
  const modeRef = useRef<'local' | 'youtube' | 'idle'>('idle');
  const speedRef = useRef(1);
  const volumeRef = useRef(1);
  const tickCountRef = useRef(0);
  const [queue, setQueue] = useState<QueueTrack[]>([]);

  const [ui, setUi] = useState<PlayerUiState>({
    id: null,
    playing: false,
    buffering: false,
    durationMs: 0,
    positionMs: 0,
    speed: 1,
    hasPrev: false,
    hasNext: false,
    mode: 'idle',
    error: null,
  });

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const markCompleted = useCallback(
    (id: string) => {
      prefs.setCompleted(id, true);
      prefs.setPosition(id, 0);
      prefs.setLastPlayed(id, Date.now());
      onProgressBump();
    },
    [onProgressBump],
  );

  const saveProgress = useCallback(
    (id: string, posMs: number, durMs: number) => {
      if (!id) return;
      if (durMs > 0 && posMs >= durMs - 10_000) {
        markCompleted(id);
        return;
      }
      if (posMs > 5000 && prefs.isCompleted(id)) {
        prefs.setCompleted(id, false);
      }
      prefs.setPosition(id, posMs);
      prefs.setLastPlayed(id, Date.now());
      onProgressBump();
    },
    [markCompleted, onProgressBump],
  );

  const loadTrackRef = useRef<(idx: number) => Promise<void>>(async () => {});

  const loadTrack = useCallback(
    async (idx: number) => {
      const track = queueRef.current[idx];
      if (!track) return;

      // Save previous track progress
      const prevTrack = queueRef.current[indexRef.current];
      if (prevTrack && prevTrack.id !== track.id) {
        if (modeRef.current === 'local' && audioRef.current) {
          saveProgress(
            prevTrack.id,
            audioRef.current.currentTime * 1000,
            (audioRef.current.duration || prevTrack.durationSec) * 1000,
          );
        } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
          const cur = (ytPlayerRef.current.getCurrentTime?.() || 0) * 1000;
          const dur = (ytPlayerRef.current.getDuration?.() || prevTrack.durationSec) * 1000;
          saveProgress(prevTrack.id, cur, dur);
        }
      }

      indexRef.current = idx;
      const saved = prefs.getPosition(track.id);
      const startMs =
        saved > 5000 && saved < track.durationSec * 1000 - 10_000 ? saved : 0;
      if (prefs.isCompleted(track.id) && startMs === 0) {
        prefs.setCompleted(track.id, false);
      }
      prefs.setLastPlayed(track.id, Date.now());
      onProgressBump();

      const hasPrev = idx > 0;
      const hasNext = idx < queueRef.current.length - 1;

      setUi({
        id: track.id,
        playing: false,
        buffering: true,
        durationMs: track.durationSec * 1000,
        positionMs: startMs,
        speed: speedRef.current,
        hasPrev,
        hasNext,
        mode: track.isLocal ? 'local' : 'youtube',
        error: null,
      });

      // MediaSession metadata
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: displayTitle(track.title),
          artist: storyByline(track.title, track.playlist, track.channel),
          artwork: track.thumb ? [{ src: track.thumb, sizes: '320x180', type: 'image/jpeg' }] : [],
        });
      }

      // Stop other backend
      if (track.isLocal) {
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
        modeRef.current = 'local';
        const blob = await idbLibrary.getAudio(track.id);
        if (!blob) {
          setUi((s) => ({
            ...s,
            buffering: false,
            error: 'Downloaded audio file missing. Try downloading again.',
          }));
          return;
        }
        revokeObjectUrl();
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const a = audioRef.current;
        a.src = url;
        a.playbackRate = speedRef.current;
        a.volume = Math.max(0, Math.min(1, volumeRef.current));
        a.onloadedmetadata = () => {
          a.currentTime = startMs / 1000;
          setUi((s) => ({
            ...s,
            durationMs: Number.isFinite(a.duration) ? a.duration * 1000 : track.durationSec * 1000,
          }));
        };
        a.onplaying = () => setUi((s) => ({ ...s, playing: true, buffering: false, error: null }));
        a.onpause = () => {
          setUi((s) => ({ ...s, playing: false }));
          saveProgress(track.id, a.currentTime * 1000, (a.duration || track.durationSec) * 1000);
        };
        a.onwaiting = () => setUi((s) => ({ ...s, buffering: true }));
        a.onended = () => {
          markCompleted(track.id);
          const isLast = indexRef.current >= queueRef.current.length - 1;
          if (onTrackEndedRef?.current?.(isLast)) {
            setUi((s) => ({ ...s, playing: false, positionMs: s.durationMs }));
            return;
          }
          if (!isLast) {
            void loadTrackRef.current(indexRef.current + 1);
          } else {
            setUi((s) => ({ ...s, playing: false, positionMs: s.durationMs }));
          }
        };
        a.onerror = () =>
          setUi((s) => ({ ...s, buffering: false, playing: false, error: 'Could not play audio.' }));

        try {
          await a.play();
        } catch {
          setUi((s) => ({ ...s, buffering: false, playing: false }));
        }
      } else {
        // Streaming playback via YouTube IFrame API
        if (audioRef.current) {
          audioRef.current.pause();
          revokeObjectUrl();
        }
        modeRef.current = 'youtube';
        try {
          await loadYouTubeIframeApi();
          if (!ytHostRef.current) return;

          if (!ytPlayerRef.current) {
            const container = document.createElement('div');
            ytHostRef.current.innerHTML = '';
            ytHostRef.current.appendChild(container);
            ytPlayerRef.current = new window.YT.Player(container, {
              height: '180',
              width: '320',
              videoId: track.id,
              playerVars: {
                autoplay: 1,
                controls: 0,
                playsinline: 1,
                start: Math.floor(startMs / 1000),
                rel: 0,
                modestbranding: 1,
              },
              events: {
                onReady: (ev: any) => {
                  ytReadyRef.current = true;
                  ev.target.setPlaybackRate(speedRef.current);
                  try {
                    ev.target.setVolume(Math.round(volumeRef.current * 100));
                  } catch {
                    // ignore
                  }
                  ev.target.playVideo();
                },
                onStateChange: (ev: any) => {
                  const YTState = window.YT.PlayerState;
                  if (ev.data === YTState.PLAYING) {
                    const dur = (ev.target.getDuration?.() || 0) * 1000;
                    setUi((s) => ({
                      ...s,
                      playing: true,
                      buffering: false,
                      durationMs: dur > 0 ? dur : s.durationMs,
                      error: null,
                    }));
                  } else if (ev.data === YTState.BUFFERING) {
                    setUi((s) => ({ ...s, buffering: true }));
                  } else if (ev.data === YTState.PAUSED) {
                    setUi((s) => ({ ...s, playing: false, buffering: false }));
                    const curTrack = queueRef.current[indexRef.current];
                    if (curTrack) {
                      saveProgress(
                        curTrack.id,
                        (ev.target.getCurrentTime?.() || 0) * 1000,
                        (ev.target.getDuration?.() || curTrack.durationSec) * 1000,
                      );
                    }
                  } else if (ev.data === YTState.ENDED) {
                    const curTrack = queueRef.current[indexRef.current];
                    if (curTrack) markCompleted(curTrack.id);
                    const isLast = indexRef.current >= queueRef.current.length - 1;
                    if (onTrackEndedRef?.current?.(isLast)) {
                      setUi((s) => ({ ...s, playing: false }));
                      return;
                    }
                    if (!isLast) {
                      void loadTrackRef.current(indexRef.current + 1);
                    } else {
                      setUi((s) => ({ ...s, playing: false }));
                    }
                  }
                },
                onError: () => {
                  setUi((s) => ({
                    ...s,
                    playing: false,
                    buffering: false,
                    error: 'YouTube playback unavailable here. Open the story in YouTube.',
                  }));
                },
              },
            });
          } else if (ytReadyRef.current) {
            ytPlayerRef.current.loadVideoById({
              videoId: track.id,
              startSeconds: Math.floor(startMs / 1000),
            });
            ytPlayerRef.current.setPlaybackRate(speedRef.current);
          }
        } catch {
          setUi((s) => ({
            ...s,
            buffering: false,
            error: 'Could not initialize YouTube streaming player.',
          }));
        }
      }
    },
    [markCompleted, onProgressBump, saveProgress],
  );

  loadTrackRef.current = loadTrack;

  // Poll active playback position every 200ms (same as PlayerController.kt)
  useEffect(() => {
    const id = window.setInterval(() => {
      const curTrack = queueRef.current[indexRef.current];
      if (!curTrack) return;

      if (modeRef.current === 'local' && audioRef.current) {
        const posMs = audioRef.current.currentTime * 1000;
        const durMs = Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration * 1000
          : curTrack.durationSec * 1000;
        setUi((s) => ({ ...s, positionMs: posMs, durationMs: durMs }));
        if (!audioRef.current.paused && ++tickCountRef.current % 25 === 0) {
          saveProgress(curTrack.id, posMs, durMs);
        }
      } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
        const posMs = (ytPlayerRef.current.getCurrentTime?.() || 0) * 1000;
        const durMs = (ytPlayerRef.current.getDuration?.() || curTrack.durationSec) * 1000;
        const state = ytPlayerRef.current.getPlayerState?.();
        const isPlaying = window.YT?.PlayerState?.PLAYING === state;
        setUi((s) => ({ ...s, positionMs: posMs, durationMs: durMs }));
        if (isPlaying && ++tickCountRef.current % 25 === 0) {
          saveProgress(curTrack.id, posMs, durMs);
        }
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [saveProgress]);

  const pause = useCallback(() => {
    if (modeRef.current === 'local' && audioRef.current) {
      if (!audioRef.current.paused) audioRef.current.pause();
    } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    volumeRef.current = clamped;
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(clamped * 100));
      } catch {
        // ignore
      }
    }
  }, []);

  const toggle = useCallback(() => {
    if (modeRef.current === 'local' && audioRef.current) {
      if (audioRef.current.paused) void audioRef.current.play();
      else audioRef.current.pause();
    } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      const st = ytPlayerRef.current.getPlayerState?.();
      if (st === window.YT?.PlayerState?.PLAYING) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
    }
  }, []);

  const playQueue = useCallback(
    (items: QueueTrack[], startId: string) => {
      const curTrack = queueRef.current[indexRef.current];
      if (curTrack && curTrack.id === startId) {
        if (!ui.playing) toggle();
        return;
      }
      queueRef.current = items;
      setQueue(items);
      const idx = Math.max(0, items.findIndex((it) => it.id === startId));
      void loadTrack(idx);
    },
    [loadTrack, toggle, ui.playing],
  );

  const seekTo = useCallback((ms: number) => {
    const safeMs = Math.max(0, ms);
    if (modeRef.current === 'local' && audioRef.current) {
      audioRef.current.currentTime = safeMs / 1000;
    } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.seekTo(safeMs / 1000, true);
    }
    setUi((s) => ({ ...s, positionMs: safeMs }));
  }, []);

  const skip = useCallback(
    (deltaMs: number) => {
      seekTo(Math.max(0, ui.positionMs + deltaMs));
    },
    [seekTo, ui.positionMs],
  );

  const setSpeed = useCallback((s: number) => {
    speedRef.current = s;
    if (modeRef.current === 'local' && audioRef.current) {
      audioRef.current.playbackRate = s;
    } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.setPlaybackRate(s);
    }
    setUi((prev) => ({ ...prev, speed: s }));
  }, []);

  const next = useCallback(() => {
    if (indexRef.current < queueRef.current.length - 1) {
      void loadTrack(indexRef.current + 1);
    }
  }, [loadTrack]);

  const prev = useCallback(() => {
    if (indexRef.current > 0) {
      void loadTrack(indexRef.current - 1);
    }
  }, [loadTrack]);

  const stopIfPlaying = useCallback((id: string) => {
    const cur = queueRef.current[indexRef.current];
    if (cur?.id !== id) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    revokeObjectUrl();
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.stopVideo();
      } catch {
        // ignore
      }
    }
    queueRef.current = [];
    setQueue([]);
    indexRef.current = -1;
    modeRef.current = 'idle';
    setUi({
      id: null,
      playing: false,
      buffering: false,
      durationMs: 0,
      positionMs: 0,
      speed: speedRef.current,
      hasPrev: false,
      hasNext: false,
      mode: 'idle',
      error: null,
    });
  }, []);

  // Wire MediaSession controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!ui.playing) toggle();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (ui.playing) toggle();
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => skip(-10_000));
      navigator.mediaSession.setActionHandler('seekforward', () => skip(30_000));
      navigator.mediaSession.setActionHandler('previoustrack', ui.hasPrev ? prev : null);
      navigator.mediaSession.setActionHandler('nexttrack', ui.hasNext ? next : null);
    } catch {
      // ignore unsupported actions
    }
  }, [next, prev, skip, toggle, ui.hasNext, ui.hasPrev, ui.playing]);

  useEffect(() => {
    return () => {
      revokeObjectUrl();
    };
  }, []);

  const currentTrack =
    indexRef.current >= 0 ? queueRef.current[indexRef.current] ?? null : null;

  return {
    ui,
    queue,
    currentTrack,
    ytHostRef,
    playQueue,
    toggle,
    pause,
    setVolume,
    seekTo,
    skip,
    setSpeed,
    next,
    prev,
    stopIfPlaying,
  };
}
