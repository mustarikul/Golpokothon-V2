import { useCallback, useEffect, useRef, useState } from 'react';
import { displayTitle, storyByline } from '../data/stories';
import { idbLibrary, prefs } from '../data/storage';
import { nativeBridge } from '../utils/nativeBridge';

export interface QueueTrack {
  id: string;
  title: string;
  channel: string;
  playlist: string | null;
  playlistUrl: string | null;
  durationSec: number;
  thumb: string | null;
  isLocal: boolean;
  localAudioPath?: string | null;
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
  compactAudio = false,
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
  const compactRef = useRef(compactAudio);
  compactRef.current = compactAudio;
  const loadGenRef = useRef(0);
  const tickCountRef = useRef(0);
  const lastNativeSyncRef = useRef(0);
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

  const syncNativeMedia = useCallback(
    (playing: boolean, posMs: number, durMs: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastNativeSyncRef.current < 900) return;
      lastNativeSyncRef.current = now;
      const track = queueRef.current[indexRef.current];
      nativeBridge.setPlaybackActive(playing);
      if (!track) return;
      nativeBridge.updatePlaybackState({
        playing,
        title: displayTitle(track.title),
        artist: storyByline(track.title, track.playlist, track.channel),
        thumb: track.thumb || '',
        positionMs: Math.max(0, Math.round(posMs)),
        durationMs: Math.max(0, Math.round(durMs)),
        hasPrev: indexRef.current > 0,
        hasNext: indexRef.current < queueRef.current.length - 1,
      });
    },
    [],
  );

  const upsertHistoryForTrack = useCallback(
    (track: QueueTrack, posMs: number, durMs: number, completed: boolean) => {
      const durationSec = durMs > 1000 ? Math.round(durMs / 1000) : track.durationSec;
      prefs.upsertHistory({
        id: track.id,
        title: track.title,
        channel: track.channel,
        playlist: track.playlist,
        playlistUrl: track.playlistUrl,
        durationSec,
        thumb: track.thumb,
        positionMs: completed ? 0 : Math.max(0, Math.round(posMs)),
        completed,
        lastPlayedAt: Date.now(),
      });
    },
    [],
  );

  const markCompleted = useCallback(
    (track: QueueTrack | null, idFallback?: string) => {
      const id = track?.id ?? idFallback;
      if (!id) return;
      prefs.setCompleted(id, true);
      prefs.setPosition(id, 0);
      prefs.setLastPlayed(id, Date.now());
      if (track) upsertHistoryForTrack(track, 0, track.durationSec * 1000, true);
      onProgressBump();
    },
    [onProgressBump, upsertHistoryForTrack],
  );

  const saveProgress = useCallback(
    (track: QueueTrack | null, posMs: number, durMs: number) => {
      if (!track?.id) return;
      if (durMs > 0 && posMs >= durMs - 10_000) {
        markCompleted(track);
        return;
      }
      if (posMs > 5000 && prefs.isCompleted(track.id)) {
        prefs.setCompleted(track.id, false);
      }
      const isDone = prefs.isCompleted(track.id);
      prefs.setPosition(track.id, Math.max(0, Math.round(posMs)));
      prefs.setLastPlayed(track.id, Date.now());
      upsertHistoryForTrack(track, posMs, durMs, isDone);
      onProgressBump();
    },
    [markCompleted, onProgressBump, upsertHistoryForTrack],
  );

  const loadTrackRef = useRef<(idx: number) => Promise<void>>(async () => {});

  const attachAudioElement = useCallback(
    (
      gen: number,
      track: QueueTrack,
      srcUrl: string,
      startMs: number,
      onStreamError?: () => void,
    ) => {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const a = audioRef.current;
      a.pause();
      a.src = srcUrl;
      a.preload = 'auto';
      a.playbackRate = speedRef.current;
      a.volume = Math.max(0, Math.min(1, volumeRef.current));

      let appliedStart = false;
      a.onloadedmetadata = () => {
        if (loadGenRef.current !== gen) return;
        if (!appliedStart && startMs > 0) {
          try {
            a.currentTime = startMs / 1000;
          } catch {
            // ignore
          }
          appliedStart = true;
        }
        const durMs = Number.isFinite(a.duration) ? a.duration * 1000 : track.durationSec * 1000;
        setUi((s) => ({ ...s, durationMs: durMs }));
      };
      a.onplaying = () => {
        if (loadGenRef.current !== gen) return;
        const durMs = Number.isFinite(a.duration) ? a.duration * 1000 : track.durationSec * 1000;
        const posMs = a.currentTime * 1000;
        setUi((s) => ({ ...s, playing: true, buffering: false, error: null }));
        syncNativeMedia(true, posMs, durMs, true);
      };
      a.onpause = () => {
        if (loadGenRef.current !== gen) return;
        const durMs = (Number.isFinite(a.duration) ? a.duration : track.durationSec) * 1000;
        const posMs = a.currentTime * 1000;
        setUi((s) => ({ ...s, playing: false }));
        saveProgress(track, posMs, durMs);
        syncNativeMedia(false, posMs, durMs, true);
      };
      a.onwaiting = () => {
        if (loadGenRef.current !== gen) return;
        setUi((s) => ({ ...s, buffering: true }));
      };
      a.onended = () => {
        if (loadGenRef.current !== gen) return;
        markCompleted(track);
        const isLast = indexRef.current >= queueRef.current.length - 1;
        if (onTrackEndedRef?.current?.(isLast)) {
          setUi((s) => ({ ...s, playing: false, positionMs: s.durationMs }));
          syncNativeMedia(false, track.durationSec * 1000, track.durationSec * 1000, true);
          return;
        }
        if (!isLast) {
          void loadTrackRef.current(indexRef.current + 1);
        } else {
          setUi((s) => ({ ...s, playing: false, positionMs: s.durationMs }));
          syncNativeMedia(false, track.durationSec * 1000, track.durationSec * 1000, true);
        }
      };
      a.onerror = () => {
        if (loadGenRef.current !== gen) return;
        if (onStreamError) {
          onStreamError();
          return;
        }
        setUi((s) => ({ ...s, buffering: false, playing: false, error: 'Could not play audio.' }));
        syncNativeMedia(false, 0, track.durationSec * 1000, true);
      };

      void a.play().catch(() => {
        if (loadGenRef.current !== gen) return;
        setUi((s) => ({ ...s, buffering: false, playing: false }));
      });
    },
    [markCompleted, onTrackEndedRef, saveProgress, syncNativeMedia],
  );

  const loadYouTubeFallback = useCallback(
    async (gen: number, track: QueueTrack, startMs: number) => {
      modeRef.current = 'youtube';
      setUi((s) => ({ ...s, mode: 'youtube' }));
      try {
        await loadYouTubeIframeApi();
        if (loadGenRef.current !== gen || !ytHostRef.current) return;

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
                const curTrack = queueRef.current[indexRef.current] ?? null;
                if (ev.data === YTState.PLAYING) {
                  const dur = (ev.target.getDuration?.() || 0) * 1000;
                  const pos = (ev.target.getCurrentTime?.() || 0) * 1000;
                  setUi((s) => ({
                    ...s,
                    playing: true,
                    buffering: false,
                    durationMs: dur > 0 ? dur : s.durationMs,
                    error: null,
                  }));
                  syncNativeMedia(true, pos, dur || curTrack?.durationSec * 1000 || 0, true);
                } else if (ev.data === YTState.BUFFERING) {
                  setUi((s) => ({ ...s, buffering: true }));
                } else if (ev.data === YTState.PAUSED) {
                  const pos = (ev.target.getCurrentTime?.() || 0) * 1000;
                  const dur = (ev.target.getDuration?.() || curTrack?.durationSec || 0) * 1000;
                  setUi((s) => ({ ...s, playing: false, buffering: false }));
                  if (curTrack) saveProgress(curTrack, pos, dur);
                  syncNativeMedia(false, pos, dur, true);
                } else if (ev.data === YTState.ENDED) {
                  if (curTrack) markCompleted(curTrack);
                  const isLast = indexRef.current >= queueRef.current.length - 1;
                  if (onTrackEndedRef?.current?.(isLast)) {
                    setUi((s) => ({ ...s, playing: false }));
                    syncNativeMedia(false, 0, 0, true);
                    return;
                  }
                  if (!isLast) {
                    void loadTrackRef.current(indexRef.current + 1);
                  } else {
                    setUi((s) => ({ ...s, playing: false }));
                    syncNativeMedia(false, 0, 0, true);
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
                syncNativeMedia(false, 0, 0, true);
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
    },
    [markCompleted, onTrackEndedRef, saveProgress, syncNativeMedia],
  );

  const loadTrack = useCallback(
    async (idx: number) => {
      const track = queueRef.current[idx];
      if (!track) return;
      const gen = ++loadGenRef.current;

      // Prompt Android 13+ notification permission once when starting playback
      nativeBridge.requestNotificationPermission();

      // Save previous track progress before switching
      const prevTrack = queueRef.current[indexRef.current];
      if (prevTrack && prevTrack.id !== track.id) {
        if (modeRef.current === 'local' && audioRef.current) {
          saveProgress(
            prevTrack,
            audioRef.current.currentTime * 1000,
            (audioRef.current.duration || prevTrack.durationSec) * 1000,
          );
        } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
          const cur = (ytPlayerRef.current.getCurrentTime?.() || 0) * 1000;
          const dur = (ytPlayerRef.current.getDuration?.() || prevTrack.durationSec) * 1000;
          saveProgress(prevTrack, cur, dur);
        }
      }

      indexRef.current = idx;
      const saved = prefs.getPosition(track.id);
      const isDone = prefs.isCompleted(track.id);
      const startMs =
        !isDone && saved > 5000 && saved < track.durationSec * 1000 - 10_000 ? saved : 0;
      prefs.setLastPlayed(track.id, Date.now());
      upsertHistoryForTrack(track, startMs, track.durationSec * 1000, isDone);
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
      syncNativeMedia(false, startMs, track.durationSec * 1000, true);

      // Pause YouTube player when starting HTML5 audio
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }

      // 1) Offline downloaded episode (native Android file OR IndexedDB blob)
      if (track.isLocal) {
        modeRef.current = 'local';
        if (track.localAudioPath) {
          revokeObjectUrl();
          attachAudioElement(gen, track, nativeBridge.toLocalFileUrl(track.localAudioPath), startMs);
          return;
        }
        const blob = await idbLibrary.getAudio(track.id);
        if (loadGenRef.current !== gen) return;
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
        attachAudioElement(gen, track, url, startMs);
        return;
      }

      // 2) Streaming inside Android APK: resolve direct audio stream URL first so
      //    background playback, lock-screen controls, and fade-out work flawlessly!
      if (audioRef.current) {
        audioRef.current.pause();
        revokeObjectUrl();
      }

      if (nativeBridge.hasStreamResolver()) {
        const resolved = await nativeBridge.resolveAudioUrl(track.id, compactRef.current);
        if (loadGenRef.current !== gen) return;
        if (resolved.ok && resolved.url) {
          modeRef.current = 'local';
          setUi((s) => ({ ...s, mode: 'youtube' })); // display "Streaming" label
          attachAudioElement(gen, track, resolved.url, startMs, () => {
            void loadYouTubeFallback(gen, track, startMs);
          });
          return;
        }
      }

      // 3) Fallback to YouTube IFrame API (web browser or when direct stream unavailable)
      await loadYouTubeFallback(gen, track, startMs);
    },
    [
      attachAudioElement,
      loadYouTubeFallback,
      onProgressBump,
      saveProgress,
      syncNativeMedia,
      upsertHistoryForTrack,
    ],
  );

  loadTrackRef.current = loadTrack;

  // Poll active playback position every 200ms
  useEffect(() => {
    const id = window.setInterval(() => {
      const curTrack = queueRef.current[indexRef.current];
      if (!curTrack) return;

      if (modeRef.current === 'local' && audioRef.current) {
        const posMs = audioRef.current.currentTime * 1000;
        const durMs = Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration * 1000
          : curTrack.durationSec * 1000;
        const isPlaying = !audioRef.current.paused;
        setUi((s) => ({ ...s, positionMs: posMs, durationMs: durMs }));
        if (isPlaying) {
          syncNativeMedia(true, posMs, durMs, false);
          if (++tickCountRef.current % 25 === 0) {
            saveProgress(curTrack, posMs, durMs);
          }
        }
      } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
        const posMs = (ytPlayerRef.current.getCurrentTime?.() || 0) * 1000;
        const durMs = (ytPlayerRef.current.getDuration?.() || curTrack.durationSec) * 1000;
        const state = ytPlayerRef.current.getPlayerState?.();
        const isPlaying = window.YT?.PlayerState?.PLAYING === state;
        setUi((s) => ({ ...s, positionMs: posMs, durationMs: durMs }));
        if (isPlaying) {
          syncNativeMedia(true, posMs, durMs, false);
          if (++tickCountRef.current % 25 === 0) {
            saveProgress(curTrack, posMs, durMs);
          }
        }
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [saveProgress, syncNativeMedia]);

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
    nativeBridge.setPlaybackActive(false);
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

  const seekTo = useCallback(
    (ms: number) => {
      const safeMs = Math.max(0, ms);
      if (modeRef.current === 'local' && audioRef.current) {
        audioRef.current.currentTime = safeMs / 1000;
      } else if (modeRef.current === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.seekTo(safeMs / 1000, true);
      }
      const curTrack = queueRef.current[indexRef.current];
      if (curTrack) {
        const durMs = ui.durationMs || curTrack.durationSec * 1000;
        if (durMs > 0 && safeMs < durMs - 10_000 && prefs.isCompleted(curTrack.id)) {
          prefs.setCompleted(curTrack.id, false);
        }
        saveProgress(curTrack, safeMs, durMs);
        syncNativeMedia(ui.playing, safeMs, durMs, true);
      }
      setUi((s) => ({ ...s, positionMs: safeMs }));
    },
    [saveProgress, syncNativeMedia, ui.durationMs, ui.playing],
  );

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
    nativeBridge.stopPlaybackService();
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

  // Wire Web MediaSession controls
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
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime * 1000);
      });
    } catch {
      // ignore unsupported actions
    }
  }, [next, prev, seekTo, skip, toggle, ui.hasNext, ui.hasPrev, ui.playing]);

  // Wire Native Android MediaSession Notification actions
  useEffect(() => {
    window.__gkMediaAction = (action: string, arg?: number) => {
      switch (action) {
        case 'play':
          if (!ui.playing) toggle();
          break;
        case 'pause':
          pause();
          break;
        case 'toggle':
          toggle();
          break;
        case 'next':
          next();
          break;
        case 'prev':
          prev();
          break;
        case 'seekTo':
          if (typeof arg === 'number' && Number.isFinite(arg)) seekTo(arg);
          break;
        case 'stop':
          pause();
          nativeBridge.stopPlaybackService();
          break;
      }
    };
    return () => {
      delete window.__gkMediaAction;
    };
  }, [next, pause, prev, seekTo, toggle, ui.playing]);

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
