import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Zap } from 'lucide-react';
import { CHANNELS, ChannelId, channelById } from './data/channels';
import {
  AI_CAPTION_LANG,
  type Cue,
  type DlState,
  type Episode,
  type Load,
  type PlaylistStub,
  type ReleaseInfo,
  type UpdateState,
  type VideoStub,
} from './data/models';
import { displayTitle, groupStories, storyByline, type SeriesStory } from './data/stories';
import { pickGreeting } from './data/greetings';
import { parseVtt } from './data/vtt';
import {
  checkLatestRelease,
  fetchBundledIds,
  fetchBundledVtt,
  fetchCaptions,
  fetchPlaylists,
  fetchVideos,
  probeCaption,
  thumbProxyUrl,
} from './data/api';
import { idbLibrary, prefs } from './data/storage';
import {
  buildM3CssVars,
  defaultSeedArgb,
  extractSeedForArtwork,
} from './theme/artworkTheme';
import { HomeScreen, PlaylistScreen, StoryScreen } from './components/BrowseScreens';
import { MiniPlayer } from './components/MiniPlayer';
import { PlayerScreen } from './components/PlayerScreen';
import { SettingsDialog } from './components/SettingsDialog';
import { UpdateOverlay } from './components/UpdateOverlay';
import type { RowEnv } from './components/Rows';
import { useAudioEngine, type QueueTrack } from './player/useAudioEngine';

interface NavState {
  playlist: PlaylistStub | null;
  storyKey: string | null;
}

function samePlaylists(a: PlaylistStub[], b: PlaylistStub[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.url === b[i].url && x.name === b[i].name && x.count === b[i].count);
}

function sameVideos(a: VideoStub[], b: VideoStub[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.id === b[i].id && x.title === b[i].title);
}

export const App: React.FC = () => {
  // ---- Settings & Theme ----
  const initialSettings = useMemo(() => prefs.getSettings(), []);
  const [themeMode, setThemeModeState] = useState(initialSettings.theme);
  const [artworkColors, setArtworkColorsState] = useState(initialSettings.artworkColors);
  const [compact, setCompactState] = useState(initialSettings.compact);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark = themeMode === 1 ? false : themeMode === 2 ? true : systemDark;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const setThemeMode = (m: number) => {
    prefs.setTheme(m);
    setThemeModeState(m);
  };
  const setArtworkColors = (on: boolean) => {
    prefs.setArtworkColors(on);
    setArtworkColorsState(on);
  };
  const setCompact = (on: boolean) => {
    prefs.setCompact(on);
    setCompactState(on);
  };

  // ---- Greeting ----
  const [greeting] = useState(() => pickGreeting());

  // ---- Navigation ----
  const [activeChannel, setActiveChannel] = useState<ChannelId>(ChannelId.SHORT);
  const [navs, setNavs] = useState<Record<ChannelId, NavState>>({
    [ChannelId.SHORT]: { playlist: null, storyKey: null },
    [ChannelId.LONG]: { playlist: null, storyKey: null },
  });
  const [showPlayer, setShowPlayer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // ---- Snackbar ----
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // ---- Playlists & Videos Cache ----
  const [playlistsByCh, setPlaylistsByCh] = useState<Record<ChannelId, Load<PlaylistStub[]>>>({
    [ChannelId.SHORT]: { kind: 'loading' },
    [ChannelId.LONG]: { kind: 'loading' },
  });
  const [plRefreshing, setPlRefreshing] = useState<Record<ChannelId, boolean>>({
    [ChannelId.SHORT]: false,
    [ChannelId.LONG]: false,
  });
  const plLoadingRef = useRef<Set<ChannelId>>(new Set());

  const [videosByUrl, setVideosByUrl] = useState<Record<string, Load<VideoStub[]>>>({});
  const [vidRefreshing, setVidRefreshing] = useState<Record<string, boolean>>({});

  // ---- Offline Library & Downloads ----
  const [library, setLibrary] = useState<Episode[]>([]);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [downloads, setDownloads] = useState<Record<string, DlState>>({});
  const [captionsMap, setCaptionsMap] = useState<Record<string, boolean>>(() =>
    prefs.getCaptionIndex(),
  );
  const [bundledIds, setBundledIds] = useState<Set<string>>(new Set());
  const [, setProgressRev] = useState(0);
  const bumpProgress = useCallback(() => setProgressRev((r) => r + 1), []);

  // Load library + bundled captions on startup
  useEffect(() => {
    let active = true;
    void (async () => {
      const [eps, bundled] = await Promise.all([idbLibrary.list(), fetchBundledIds()]);
      if (!active) return;
      const bSet = new Set(bundled);
      setBundledIds(bSet);

      // Apply bundled captions to downloaded episodes that have none (matches Downloads.kt applyBundled)
      const updatedEps: Episode[] = [];
      for (const ep of eps) {
        if (!ep.hasCaptions && bSet.has(ep.id)) {
          const vtt = await fetchBundledVtt(ep.id);
          if (vtt) {
            const cues = parseVtt(vtt);
            if (cues.length > 0) {
              updatedEps.push(await idbLibrary.setCaptions(ep, cues, AI_CAPTION_LANG));
              continue;
            }
          }
        }
        updatedEps.push(ep);
      }
      if (!active) return;
      setLibrary(updatedEps);

      // Load local thumbnail blob URLs
      const map: Record<string, string> = {};
      for (const ep of updatedEps) {
        if (ep.hasLocalThumb) {
          const blob = await idbLibrary.getThumb(ep.id);
          if (blob) map[ep.id] = URL.createObjectURL(blob);
        }
      }
      if (active) setThumbUrls(map);
    })();
    return () => {
      active = false;
    };
  }, []);

  const libraryById = useMemo(() => {
    const map: Record<string, Episode> = {};
    for (const ep of library) map[ep.id] = ep;
    return map;
  }, [library]);

  // ---- Audio Player ----
  const engine = useAudioEngine(bumpProgress);
  const [cues, setCues] = useState<Cue[]>([]);
  const [loadingCues, setLoadingCues] = useState(false);

  // Load captions for currently playing track (IndexedDB first, else live YouTube/bundled)
  useEffect(() => {
    const id = engine.ui.id;
    if (!id) {
      setCues([]);
      return;
    }
    let cancelled = false;
    setLoadingCues(true);
    void (async () => {
      const localEp = libraryById[id];
      if (localEp) {
        const localCues = await idbLibrary.getCues(id);
        if (!cancelled) {
          setCues(localCues);
          setLoadingCues(false);
        }
        if (localCues.length > 0) return;
      }
      try {
        const res = await fetchCaptions(id);
        if (cancelled) return;
        const parsed = res.vtt ? parseVtt(res.vtt) : [];
        setCues(parsed);
        if (res.source === 'youtube') {
          prefs.setCaptionIndex(id, res.hasBengali);
          setCaptionsMap((prev) => ({ ...prev, [id]: res.hasBengali }));
        }
      } catch {
        if (!cancelled) setCues([]);
      } finally {
        if (!cancelled) setLoadingCues(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [engine.ui.id, libraryById]);

  // Screen Wake Lock while playing with captions
  useEffect(() => {
    const wantLock = showPlayer && engine.ui.playing && cues.length > 0;
    if (!wantLock || !('wakeLock' in navigator)) return;
    let sentinel: any = null;
    void (navigator as any).wakeLock
      .request('screen')
      .then((s: any) => {
        sentinel = s;
      })
      .catch(() => {});
    return () => {
      sentinel?.release?.().catch(() => {});
    };
  }, [showPlayer, engine.ui.playing, cues.length]);

  // ---- Dynamic Artwork Tinting ----
  const [playingSeed, setPlayingSeed] = useState<number | null>(null);
  const [playlistSeed, setPlaylistSeed] = useState<number | null>(null);
  const currentNav = navs[activeChannel];

  const currentTrackThumb = engine.currentTrack?.thumb || null;
  useEffect(() => {
    if (!artworkColors || !engine.ui.id || !currentTrackThumb) {
      setPlayingSeed(null);
      return;
    }
    let cancelled = false;
    void extractSeedForArtwork(engine.ui.id, currentTrackThumb).then((s) => {
      if (!cancelled) setPlayingSeed(s);
    });
    return () => {
      cancelled = true;
    };
  }, [artworkColors, engine.ui.id, currentTrackThumb]);

  useEffect(() => {
    const pl = currentNav.playlist;
    if (!artworkColors || !pl?.thumb) {
      setPlaylistSeed(null);
      return;
    }
    let cancelled = false;
    void extractSeedForArtwork(pl.url, pl.thumb).then((s) => {
      if (!cancelled) setPlaylistSeed(s);
    });
    return () => {
      cancelled = true;
    };
  }, [artworkColors, currentNav.playlist]);

  const rootThemeStyle = useMemo(
    () =>
      buildM3CssVars(
        artworkColors && playingSeed != null ? playingSeed : defaultSeedArgb(),
        isDark,
      ),
    [artworkColors, playingSeed, isDark],
  );

  const browseThemeStyle = useMemo(() => {
    if (!artworkColors || !currentNav.playlist || playlistSeed == null) return undefined;
    return buildM3CssVars(playlistSeed, isDark);
  }, [artworkColors, currentNav.playlist, playlistSeed, isDark]);

  // ---- Caption Probing (max 3 concurrent, matches MainViewModel.kt) ----
  const probeAbortRef = useRef(0);
  const probePlaylistVideos = useCallback((videos: VideoStub[]) => {
    const runId = ++probeAbortRef.current;
    const index = prefs.getCaptionIndex();
    const todo = videos.filter((v) => !(v.id in index));
    if (todo.length === 0) return;

    let cursor = 0;
    let unsure = 0;
    const worker = async () => {
      while (cursor < todo.length && unsure < 4 && probeAbortRef.current === runId) {
        const v = todo[cursor++];
        const res = await probeCaption(v.id);
        if (probeAbortRef.current !== runId) return;
        if (res === null) {
          unsure++;
        } else {
          prefs.setCaptionIndex(v.id, res);
          setCaptionsMap((prev) => ({ ...prev, [v.id]: res }));
        }
      }
    };
    void Promise.all([worker(), worker(), worker()]);
  }, []);

  // ---- Playlist Fetching ----
  const ensurePlaylists = useCallback(async (ch: ChannelId) => {
    if (plLoadingRef.current.has(ch)) return;
    plLoadingRef.current.add(ch);
    try {
      const cached = prefs.cachedPlaylists(ch);
      if (cached && cached.length > 0) {
        setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'ok', value: cached } }));
        return;
      }
      setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'loading' } }));
      const fresh = await fetchPlaylists(ch);
      prefs.savePlaylists(ch, fresh);
      setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'ok', value: fresh } }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'err', message: msg } }));
    } finally {
      plLoadingRef.current.delete(ch);
    }
  }, []);

  useEffect(() => {
    if (playlistsByCh[activeChannel].kind === 'loading') {
      void ensurePlaylists(activeChannel);
    }
  }, [activeChannel, ensurePlaylists, playlistsByCh]);

  const refreshPlaylists = useCallback(
    async (ch: ChannelId) => {
      const cur = playlistsByCh[ch];
      if (plRefreshing[ch]) return;
      if (cur.kind !== 'ok') {
        void ensurePlaylists(ch);
        return;
      }
      setPlRefreshing((prev) => ({ ...prev, [ch]: true }));
      try {
        const fresh = await fetchPlaylists(ch);
        if (fresh.length === 0 || samePlaylists(cur.value, fresh)) {
          showToast('Up to date');
        } else {
          prefs.savePlaylists(ch, fresh);
          setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'ok', value: fresh } }));
          showToast('Updated');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`Couldn't refresh: ${msg}`);
      } finally {
        setPlRefreshing((prev) => ({ ...prev, [ch]: false }));
      }
    },
    [ensurePlaylists, plRefreshing, playlistsByCh, showToast],
  );

  const openPlaylist = useCallback(
    async (p: PlaylistStub) => {
      setNavs((prev) => ({ ...prev, [activeChannel]: { playlist: p, storyKey: null } }));
      const existing = videosByUrl[p.url];
      if (existing?.kind === 'ok') {
        probePlaylistVideos(existing.value);
        return;
      }
      const cached = prefs.cachedVideos(p.url);
      if (cached) {
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: cached } }));
        probePlaylistVideos(cached);
        return;
      }
      setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'loading' } }));
      try {
        const fresh = await fetchVideos(p.url);
        prefs.saveVideos(p.url, fresh);
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: fresh } }));
        probePlaylistVideos(fresh);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'err', message: msg } }));
      }
    },
    [activeChannel, probePlaylistVideos, videosByUrl],
  );

  const refreshPlaylist = useCallback(
    async (p: PlaylistStub) => {
      if (vidRefreshing[p.url]) return;
      const cur = videosByUrl[p.url];
      if (!cur || cur.kind !== 'ok') {
        await openPlaylist(p);
        return;
      }
      setVidRefreshing((prev) => ({ ...prev, [p.url]: true }));
      try {
        const fresh = await fetchVideos(p.url);
        if (fresh.length === 0 || sameVideos(cur.value, fresh)) {
          showToast('Up to date');
        } else {
          prefs.saveVideos(p.url, fresh);
          setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: fresh } }));
          probePlaylistVideos(fresh);
          showToast('Updated');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`Couldn't refresh: ${msg}`);
      } finally {
        setVidRefreshing((prev) => ({ ...prev, [p.url]: false }));
      }
    },
    [openPlaylist, probePlaylistVideos, showToast, vidRefreshing, videosByUrl],
  );

  // ---- Downloads Queue (max 2 concurrent, matches Downloads.kt) ----
  const dlQueueRef = useRef<Array<{ video: VideoStub; playlist: PlaylistStub | null }>>([]);
  const dlActiveRef = useRef(0);

  const runDownload = useCallback(
    async (v: VideoStub, playlist: PlaylistStub | null) => {
      const setDl = (s: DlState | null) => {
        setDownloads((prev) => {
          const next = { ...prev };
          if (s === null) delete next[v.id];
          else next[v.id] = s;
          return next;
        });
      };

      try {
        setDl({ progress: null, stage: 'Captions' });
        let parsedCues: Cue[] = [];
        let captionLang: string | null = null;
        try {
          const cap = await fetchCaptions(v.id);
          if (cap.source === 'youtube') {
            prefs.setCaptionIndex(v.id, cap.hasBengali);
            setCaptionsMap((prev) => ({ ...prev, [v.id]: cap.hasBengali }));
          }
          if (cap.vtt) {
            parsedCues = parseVtt(cap.vtt);
            captionLang = cap.lang;
          }
        } catch {
          // continue even if captions fail
        }

        setDl({ progress: null, stage: 'Downloading audio' });
        const audioRes = await fetch(
          `/api/audio?id=${encodeURIComponent(v.id)}&compact=${compact ? '1' : '0'}`,
        );
        if (!audioRes.ok) {
          const errBody = await audioRes.json().catch(() => ({}));
          throw new Error(
            (errBody as { error?: string }).error || `Audio HTTP ${audioRes.status}`,
          );
        }

        const total = Number(audioRes.headers.get('content-length') || 0);
        const mime = audioRes.headers.get('content-type') || 'audio/mp4';
        const reader = audioRes.body?.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.length;
              if (total > 0) {
                setDl({ progress: Math.min(1, received / total), stage: 'Downloading audio' });
              }
            }
          }
        }
        const blobParts = chunks.map(
          (c) => c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer,
        );
        const audioBlob = new Blob(blobParts, { type: mime });
        if (audioBlob.size === 0) throw new Error('Empty audio response');

        let thumbBlob: Blob | null = null;
        if (v.thumb) {
          try {
            const tr = await fetch(thumbProxyUrl(v.thumb) || v.thumb);
            if (tr.ok) thumbBlob = await tr.blob();
          } catch {
            // optional
          }
        }

        const ep: Episode = {
          id: v.id,
          title: v.title,
          channel: v.uploader || channelById(activeChannel).title,
          durationSec: v.durationSec,
          thumb: v.thumb,
          audioMime: mime,
          audioSize: audioBlob.size,
          hasCaptions: parsedCues.length > 0,
          captionLang,
          downloadedAt: Date.now(),
          playlist: playlist?.name ?? null,
          playlistUrl: playlist?.url ?? null,
          hasLocalThumb: Boolean(thumbBlob),
        };

        await idbLibrary.save(ep, audioBlob, parsedCues, thumbBlob);
        setLibrary((prev) => [ep, ...prev.filter((e) => e.id !== ep.id)]);
        if (thumbBlob) {
          const url = URL.createObjectURL(thumbBlob);
          setThumbUrls((prev) => ({ ...prev, [ep.id]: url }));
        }
        setDl(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setDl({ progress: null, stage: 'Failed', error: msg });
      }
    },
    [activeChannel, compact],
  );

  const pumpDownloads = useCallback(() => {
    while (dlActiveRef.current < 2 && dlQueueRef.current.length > 0) {
      const next = dlQueueRef.current.shift()!;
      dlActiveRef.current++;
      void runDownload(next.video, next.playlist).finally(() => {
        dlActiveRef.current--;
        pumpDownloads();
      });
    }
  }, [runDownload]);

  const queueDownload = useCallback(
    (v: VideoStub, playlist: PlaylistStub | null) => {
      if (libraryById[v.id]) return;
      const existing = downloads[v.id];
      if (existing && !existing.error) return;
      if (dlQueueRef.current.some((q) => q.video.id === v.id)) return;
      setDownloads((prev) => ({ ...prev, [v.id]: { progress: null, stage: 'Queued' } }));
      dlQueueRef.current.push({ video: v, playlist });
      pumpDownloads();
    },
    [downloads, libraryById, pumpDownloads],
  );

  const queueDownloadAll = useCallback(
    (videos: VideoStub[], playlist: PlaylistStub) => {
      videos.forEach((v) => queueDownload(v, playlist));
    },
    [queueDownload],
  );

  const deleteEpisode = useCallback(
    async (ep: Episode) => {
      engine.stopIfPlaying(ep.id);
      await idbLibrary.remove(ep.id);
      setLibrary((prev) => prev.filter((e) => e.id !== ep.id));
      if (thumbUrls[ep.id]) {
        URL.revokeObjectURL(thumbUrls[ep.id]);
        setThumbUrls((prev) => {
          const next = { ...prev };
          delete next[ep.id];
          return next;
        });
      }
    },
    [engine, thumbUrls],
  );

  const deleteAllDownloads = useCallback(async () => {
    library.forEach((ep) => engine.stopIfPlaying(ep.id));
    await idbLibrary.clearAll();
    Object.values(thumbUrls).forEach((u) => URL.revokeObjectURL(u));
    setLibrary([]);
    setThumbUrls({});
    showToast('All downloads deleted');
  }, [engine, library, showToast, thumbUrls]);

  // ---- Play helper (builds multi-part story queue when applicable) ----
  const buildQueueForVideo = useCallback(
    (video: VideoStub, playlist: PlaylistStub | null): QueueTrack[] => {
      const playlistUrl = playlist?.url ?? null;
      const cached = playlistUrl ? prefs.cachedVideos(playlistUrl) : null;
      if (cached) {
        const series = groupStories(cached).find(
          (item): item is SeriesStory =>
            item.kind === 'series' && item.parts.some((p) => p.video.id === video.id),
        );
        if (series && series.parts.length >= 2) {
          return series.parts.map((p) => {
            const ep = libraryById[p.video.id];
            return {
              id: p.video.id,
              title: p.video.title,
              channel: ep?.channel || p.video.uploader || channelById(activeChannel).title,
              playlist: ep?.playlist ?? playlist?.name ?? null,
              playlistUrl: ep?.playlistUrl ?? playlistUrl,
              durationSec: ep?.durationSec || p.video.durationSec,
              thumb: ep?.thumb || p.video.thumb,
              isLocal: Boolean(ep),
            };
          });
        }
      }
      const ep = libraryById[video.id];
      return [
        {
          id: video.id,
          title: ep?.title || video.title,
          channel: ep?.channel || video.uploader || channelById(activeChannel).title,
          playlist: ep?.playlist ?? playlist?.name ?? null,
          playlistUrl: ep?.playlistUrl ?? playlistUrl,
          durationSec: ep?.durationSec || video.durationSec,
          thumb: ep?.thumb || video.thumb,
          isLocal: Boolean(ep),
        },
      ];
    },
    [activeChannel, libraryById],
  );

  const handlePlayVideo = useCallback(
    (video: VideoStub, playlist: PlaylistStub) => {
      const queue = buildQueueForVideo(video, playlist);
      engine.playQueue(queue, video.id);
      setShowPlayer(true);
    },
    [buildQueueForVideo, engine],
  );

  const handlePlayEpisodeId = useCallback(
    (id: string) => {
      const ep = libraryById[id];
      if (!ep) return;
      const asVideo: VideoStub = {
        id: ep.id,
        url: `https://www.youtube.com/watch?v=${ep.id}`,
        title: ep.title,
        durationSec: ep.durationSec,
        thumb: ep.thumb,
        uploader: ep.channel,
      };
      const fakePl = ep.playlistUrl
        ? { url: ep.playlistUrl, name: ep.playlist || '', count: 0, thumb: ep.thumb }
        : null;
      const queue = buildQueueForVideo(asVideo, fakePl);
      engine.playQueue(queue, id);
      setShowPlayer(true);
    },
    [buildQueueForVideo, engine, libraryById],
  );

  // ---- Locate story key helper ----
  const storyKeyFor = useCallback((playlistUrl: string, videoId: string): string | null => {
    const cached = prefs.cachedVideos(playlistUrl);
    if (!cached) return null;
    const series = groupStories(cached).find(
      (item): item is SeriesStory =>
        item.kind === 'series' && item.parts.some((p) => p.video.id === videoId),
    );
    return series?.key ?? null;
  }, []);

  const openCurrentLocation = useCallback(() => {
    const cur = engine.currentTrack;
    if (!cur?.playlistUrl) return;
    for (const ch of CHANNELS) {
      const st = playlistsByCh[ch.id];
      const list = st.kind === 'ok' ? st.value : prefs.cachedPlaylists(ch.id);
      const pl = list?.find((p) => p.url === cur.playlistUrl);
      if (pl) {
        const sKey = storyKeyFor(pl.url, cur.id);
        setActiveChannel(ch.id);
        setNavs((prev) => ({ ...prev, [ch.id]: { playlist: pl, storyKey: sKey } }));
        if (!videosByUrl[pl.url]) {
          const cached = prefs.cachedVideos(pl.url);
          if (cached) {
            setVideosByUrl((prev) => ({ ...prev, [pl.url]: { kind: 'ok', value: cached } }));
          }
        }
        setShowPlayer(false);
        return;
      }
    }
  }, [engine.currentTrack, playlistsByCh, storyKeyFor, videosByUrl]);

  // ---- GitHub App Updates ----
  const [updateState, setUpdateState] = useState<UpdateState>({ kind: 'idle' });
  const [showUpdateOverlay, setShowUpdateOverlay] = useState(false);

  const checkUpdates = useCallback(async () => {
    setUpdateState({ kind: 'checking' });
    try {
      const rel = await checkLatestRelease();
      if (rel) {
        setUpdateState({ kind: 'available', info: rel });
        setShowSettings(false);
        setShowUpdateOverlay(true);
      } else {
        setUpdateState({ kind: 'upToDate' });
      }
    } catch (err) {
      setUpdateState({
        kind: 'failed',
        info: null,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const availableRelease: ReleaseInfo | null =
    showUpdateOverlay && updateState.kind === 'available' ? updateState.info : null;

  // ---- Shared Row Environment ----
  const rowEnv: RowEnv = useMemo(
    () => ({
      downloads,
      libraryById,
      captions: captionsMap,
      bundledIds,
      thumbUrls,
      playingId: engine.ui.id,
      isPlaying: engine.ui.playing,
      positionMs: engine.ui.positionMs,
      compact,
      getSavedPosition: (id) => prefs.getPosition(id),
      isCompleted: (id) => prefs.isCompleted(id),
    }),
    [
      bundledIds,
      captionsMap,
      compact,
      downloads,
      engine.ui.id,
      engine.ui.playing,
      engine.ui.positionMs,
      libraryById,
      thumbUrls,
    ],
  );

  // Determine current browse view
  const activePlaylist = currentNav.playlist;
  const activePlaylistVideos = activePlaylist ? videosByUrl[activePlaylist.url] : undefined;
  const activeSeries: SeriesStory | null = useMemo(() => {
    if (!currentNav.storyKey || activePlaylistVideos?.kind !== 'ok') return null;
    return (
      groupStories(activePlaylistVideos.value).find(
        (item): item is SeriesStory =>
          item.kind === 'series' && item.key === currentNav.storyKey,
      ) ?? null
    );
  }, [activePlaylistVideos, currentNav.storyKey]);

  const downloadsBytes = useMemo(
    () => library.reduce((sum, ep) => sum + (ep.audioSize || 0), 0),
    [library],
  );

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col"
      style={{
        ...rootThemeStyle,
        backgroundColor: 'var(--md-background)',
        color: 'var(--md-on-background)',
      }}
    >
      {/* Hidden YouTube IFrame container for streaming non-downloaded episodes */}
      <div
        ref={engine.ytHostRef}
        aria-hidden="true"
        className="fixed -left-[9999px] -top-[9999px] w-[320px] h-[180px] pointer-events-none opacity-0"
      />

      {/* Browse canvas (re-tinted when inside a playlist with artwork colours enabled) */}
      <div
        className="flex-1 min-h-0 flex flex-col"
        style={browseThemeStyle ? { ...browseThemeStyle, backgroundColor: 'var(--md-surface)', color: 'var(--md-on-surface)' } : undefined}
      >
        {activePlaylist && currentNav.storyKey && activeSeries ? (
          <StoryScreen
            playlist={activePlaylist}
            series={activeSeries}
            refreshing={Boolean(vidRefreshing[activePlaylist.url])}
            env={rowEnv}
            onBack={() =>
              setNavs((prev) => ({
                ...prev,
                [activeChannel]: { playlist: activePlaylist, storyKey: null },
              }))
            }
            onRefresh={() => void refreshPlaylist(activePlaylist)}
            onDownloadAll={queueDownloadAll}
            onDownload={queueDownload}
            onPlay={handlePlayVideo}
            onDelete={(ep) => void deleteEpisode(ep)}
          />
        ) : activePlaylist ? (
          <PlaylistScreen
            playlist={activePlaylist}
            state={activePlaylistVideos || { kind: 'loading' }}
            refreshing={Boolean(vidRefreshing[activePlaylist.url])}
            env={rowEnv}
            onBack={() =>
              setNavs((prev) => ({
                ...prev,
                [activeChannel]: { playlist: null, storyKey: null },
              }))
            }
            onRefresh={() => void refreshPlaylist(activePlaylist)}
            onDownloadAll={queueDownloadAll}
            onDownload={queueDownload}
            onOpenStory={(storyKey) =>
              setNavs((prev) => ({
                ...prev,
                [activeChannel]: { playlist: activePlaylist, storyKey },
              }))
            }
            onPlay={handlePlayVideo}
            onDelete={(ep) => void deleteEpisode(ep)}
          />
        ) : (
          <HomeScreen
            channel={activeChannel}
            greeting={greeting}
            state={playlistsByCh[activeChannel]}
            refreshing={plRefreshing[activeChannel]}
            library={library}
            env={rowEnv}
            getLastPlayed={(id) => prefs.getLastPlayed(id)}
            onRefresh={() => void refreshPlaylists(activeChannel)}
            onOpenSettings={() => setShowSettings(true)}
            onOpenPlaylist={(p) => void openPlaylist(p)}
            onPlayEpisodeId={handlePlayEpisodeId}
            onOpenEpisodeLocation={(ep, pl) => {
              const sKey = storyKeyFor(pl.url, ep.id);
              void openPlaylist(pl).then(() => {
                if (sKey) {
                  setNavs((prev) => ({
                    ...prev,
                    [activeChannel]: { playlist: pl, storyKey: sKey },
                  }));
                }
              });
            }}
          />
        )}
      </div>

      {/* Bottom Dock: Floating MiniPlayer + Material 3 NavigationBar */}
      <div className="shrink-0 relative z-30" style={{ backgroundColor: 'var(--md-surface-container)' }}>
        {engine.currentTrack && (
          <div style={{ backgroundColor: 'var(--md-background)' }}>
            <MiniPlayer
              title={displayTitle(engine.currentTrack.title)}
              subtitle={storyByline(
                engine.currentTrack.title,
                engine.currentTrack.playlist,
                engine.currentTrack.channel,
              )}
              thumb={engine.currentTrack.thumb}
              localThumbUrl={thumbUrls[engine.currentTrack.id]}
              playing={engine.ui.playing}
              buffering={engine.ui.buffering}
              positionMs={engine.ui.positionMs}
              durationMs={engine.ui.durationMs}
              onToggle={engine.toggle}
              onOpen={() => setShowPlayer(true)}
            />
          </div>
        )}

        <nav
          className="h-16 flex items-center justify-center gap-8 sm:gap-16 px-4"
          style={{
            backgroundColor: 'var(--md-surface-container)',
            borderTop: '1px solid var(--md-outline-variant)',
          }}
          aria-label="Channels"
        >
          {CHANNELS.map((ch) => {
            const selected = activeChannel === ch.id;
            const Icon = ch.id === ChannelId.SHORT ? Zap : BookOpen;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  if (selected) {
                    setNavs((prev) => ({
                      ...prev,
                      [ch.id]: { playlist: null, storyKey: null },
                    }));
                  } else {
                    setActiveChannel(ch.id);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1 min-w-[72px] cursor-pointer"
                aria-current={selected ? 'page' : undefined}
              >
                <span
                  className="inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--md-secondary-container)' : 'transparent',
                    color: selected ? 'var(--md-on-secondary-container)' : 'var(--md-on-surface-variant)',
                  }}
                >
                  <Icon className={`w-5 h-5 ${selected ? 'fill-current' : ''}`} />
                </span>
                <span
                  className="text-xs font-medium leading-none"
                  style={{
                    color: selected ? 'var(--md-on-surface)' : 'var(--md-on-surface-variant)',
                  }}
                >
                  {ch.tabLabel}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Full-Screen Player Overlay */}
      {showPlayer && engine.currentTrack && (
        <PlayerScreen
          id={engine.currentTrack.id}
          title={engine.currentTrack.title}
          playlist={engine.currentTrack.playlist}
          channel={engine.currentTrack.channel}
          thumb={engine.currentTrack.thumb}
          localThumbUrl={thumbUrls[engine.currentTrack.id]}
          playing={engine.ui.playing}
          buffering={engine.ui.buffering}
          positionMs={engine.ui.positionMs}
          durationMs={engine.ui.durationMs}
          speed={engine.ui.speed}
          hasPrev={engine.ui.hasPrev}
          hasNext={engine.ui.hasNext}
          cues={cues}
          loadingCues={loadingCues}
          error={engine.ui.error}
          mode={engine.ui.mode}
          onClose={() => setShowPlayer(false)}
          onOpenLocation={openCurrentLocation}
          onToggle={engine.toggle}
          onSeek={engine.seekTo}
          onSkip={engine.skip}
          onPrev={engine.prev}
          onNext={engine.next}
          onSpeed={engine.setSpeed}
        />
      )}

      {/* Settings Dialog */}
      <SettingsDialog
        open={showSettings}
        onClose={() => setShowSettings(false)}
        themeMode={themeMode}
        setThemeMode={setThemeMode}
        artworkColors={artworkColors}
        setArtworkColors={setArtworkColors}
        compact={compact}
        setCompact={setCompact}
        episodeCount={library.length}
        downloadsBytes={downloadsBytes}
        cacheBytes={prefs.browseCacheBytes()}
        updateState={updateState}
        onCheckUpdates={() => void checkUpdates()}
        onViewUpdate={() => {
          setShowSettings(false);
          setShowUpdateOverlay(true);
        }}
        onDeleteAllDownloads={() => void deleteAllDownloads()}
        onClearCache={() => {
          prefs.clearBrowseCache();
          showToast('Cache cleared');
        }}
      />

      {/* GitHub Update Overlay */}
      <UpdateOverlay
        info={availableRelease}
        onDismiss={() => setShowUpdateOverlay(false)}
      />

      {/* Snackbar Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] px-5 py-3 rounded-xl text-sm font-medium shadow-lg whitespace-nowrap"
          style={{
            backgroundColor: 'var(--md-on-surface)',
            color: 'var(--md-surface)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
export default App;
