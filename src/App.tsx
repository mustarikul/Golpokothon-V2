import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHANNELS, ChannelId, channelById } from './data/channels';
import {
  AI_CAPTION_LANG,
  type Cue,
  type DlState,
  type Episode,
  type HistoryEntry,
  type Load,
  type PlaylistStub,
  type ReleaseInfo,
  type UpdateState,
  type VideoStub,
} from './data/models';
import {
  catalogGroupChannel,
  catalogGroupLabel,
  catalogGroupUrl,
  catalogVideosForGroup,
  loadCatalog,
  ytThumbUrl,
  type CatalogGroup,
  type CuratedCatalog,
} from './data/catalog';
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
import { DesktopNavRail, MobileFloatingNav, type AppRoute } from './components/NavShell';
import { DiscoverView, type ChannelFilter, type TaggedPlaylist } from './components/DiscoverView';
import { WritersView, type ExploreCategory } from './components/WritersView';
import { LibraryView } from './components/LibraryView';
import { CollectionView, type CollectionEnv } from './components/CollectionView';
import { SettingsPage } from './components/SettingsPage';
import { ExpressiveMiniPlayer } from './components/ExpressiveMiniPlayer';
import { ExpressivePlayer } from './components/ExpressivePlayer';
import { UpdateOverlay } from './components/UpdateOverlay';
import { Pixel8aFrame } from './components/Pixel8aFrame';
import { usePhoneMode } from './context/PhoneContext';
import { useAudioEngine, type QueueTrack } from './player/useAudioEngine';
import { useSleepTimer } from './hooks/useSleepTimer';
import { haptics } from './utils/haptics';
import { nativeBridge } from './utils/nativeBridge';

interface ActiveCollection {
  playlist: TaggedPlaylist;
  seriesKey: string | null;
}

function samePlaylists(a: PlaylistStub[], b: PlaylistStub[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.url === b[i].url && x.name === b[i].name && x.count === b[i].count);
}

function sameVideos(a: VideoStub[], b: VideoStub[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.id === b[i].id && x.title === b[i].title);
}

function tagChannelLabel(ch: ChannelId): string {
  return ch === ChannelId.SHORT ? 'Short' : 'Long';
}

const SnackbarToast: React.FC<{ message: string | null }> = ({ message }) => {
  const phoneMode = usePhoneMode();
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        phoneMode ? 'absolute bottom-20' : 'fixed bottom-28 lg:bottom-24'
      } left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-2xl text-xs font-medium shadow-lg whitespace-nowrap max-w-[90%] truncate m3-pop-in`}
      style={{
        backgroundColor: 'var(--md-on-surface)',
        color: 'var(--md-surface)',
      }}
    >
      {message}
    </div>
  );
};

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
  const [route, setRoute] = useState<AppRoute>('discover');
  const [exploreCategory, setExploreCategory] = useState<ExploreCategory>('writers');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [collection, setCollection] = useState<ActiveCollection | null>(null);
  const [showPlayer, setShowPlayer] = useState(false);
  const [playerClosing, setPlayerClosing] = useState(false);
  const [playerAnchorRect, setPlayerAnchorRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    hostWidth?: number;
    hostHeight?: number;
  } | null>(null);
  const [routeStack, setRouteStack] = useState<AppRoute[]>([]);
  const playerBackRef = useRef<(() => boolean) | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const miniPlayerRef = useRef<HTMLDivElement | null>(null);

  const measureMiniAnchor = useCallback(() => {
    const mini = miniPlayerRef.current;
    const stage = stageRef.current;
    if (!mini || !stage) return null;
    const mRect = mini.getBoundingClientRect();
    const sRect = stage.getBoundingClientRect();
    if (mRect.width <= 0 || mRect.height <= 0) return null;
    return {
      left: mRect.left - sRect.left,
      top: mRect.top - sRect.top,
      width: mRect.width,
      height: mRect.height,
      hostWidth: sRect.width,
      hostHeight: sRect.height,
    };
  }, []);

  const openPlayer = useCallback(() => {
    setPlayerAnchorRect(measureMiniAnchor());
    setPlayerClosing(false);
    setShowPlayer(true);
  }, [measureMiniAnchor]);

  const closePlayer = useCallback(() => {
    if (!showPlayer) return;
    setPlayerAnchorRect(measureMiniAnchor());
    setPlayerClosing(true);
  }, [measureMiniAnchor, showPlayer]);

  const selectRoute = useCallback(
    (next: AppRoute) => {
      setCollection(null);
      setRoute((cur) => {
        if (cur !== next) {
          setRouteStack((prev) => [...prev.slice(-12), cur]);
        }
        return next;
      });
    },
    [],
  );

  const openExploreCategory = useCallback((cat: ExploreCategory) => {
    setExploreCategory(cat);
    setCollection(null);
    setRoute((cur) => {
      if (cur !== 'writers') {
        setRouteStack((prev) => [...prev.slice(-12), cur]);
      }
      return 'writers';
    });
  }, []);

  // ---- Snackbar ----
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // ---- Curated CSV Catalog ----
  const [catalog, setCatalog] = useState<CuratedCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void loadCatalog()
      .then((c) => {
        if (active) {
          setCatalog(c);
          setCatalogLoading(false);
        }
      })
      .catch(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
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
  const [progressRev, setProgressRev] = useState(0);
  const bumpProgress = useCallback(() => setProgressRev((r) => r + 1), []);
  const history = useMemo(() => prefs.getHistory(), [progressRev]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [eps, bundled] = await Promise.all([idbLibrary.list(), fetchBundledIds()]);
      if (!active) return;
      const bSet = new Set(bundled);
      setBundledIds(bSet);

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

  // ---- Audio Player + Sleep Timer ----
  const onTrackEndedRef = useRef<((isLastInQueue: boolean) => boolean) | null>(null);
  const engine = useAudioEngine(bumpProgress, onTrackEndedRef, compact);
  const sleepTimer = useSleepTimer({
    playing: engine.ui.playing,
    onPause: engine.pause,
    onSetVolume: engine.setVolume,
    onNotify: showToast,
    onTrackEndedRef,
  });

  const [cues, setCues] = useState<Cue[]>([]);
  const [loadingCues, setLoadingCues] = useState(false);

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
        if (localEp && parsed.length > 0 && res.lang) {
          void idbLibrary.setCaptions(localEp, parsed, res.lang).then((updated) => {
            setLibrary((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
          });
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
    const pl = collection?.playlist;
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
  }, [artworkColors, collection?.playlist]);

  const rootThemeStyle = useMemo(
    () =>
      buildM3CssVars(
        artworkColors && playingSeed != null ? playingSeed : defaultSeedArgb(),
        isDark,
      ),
    [artworkColors, playingSeed, isDark],
  );

  const collectionThemeStyle = useMemo(() => {
    if (!artworkColors || !collection || playlistSeed == null) return undefined;
    return buildM3CssVars(playlistSeed, isDark);
  }, [artworkColors, collection, playlistSeed, isDark]);

  // ---- Caption Probing (max 3 concurrent) ----
  const probeAbortRef = useRef(0);
  const probePlaylistVideos = useCallback((videos: VideoStub[]) => {
    const runId = ++probeAbortRef.current;
    const index = prefs.getCaptionIndex();
    const todo = videos.filter((v) => !(v.id in index)).slice(0, 40);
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

  // ---- Live YouTube Playlist Refresh (optional sync on top of CSV catalog) ----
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
      if (fresh.length > 0) prefs.savePlaylists(ch, fresh);
      setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'ok', value: fresh } }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'err', message: msg } }));
    } finally {
      plLoadingRef.current.delete(ch);
    }
  }, []);

  const refreshChannel = useCallback(
    async (ch: ChannelId): Promise<'updated' | 'same' | 'err'> => {
      const cur = playlistsByCh[ch];
      if (cur.kind !== 'ok') {
        await ensurePlaylists(ch);
        return 'updated';
      }
      setPlRefreshing((prev) => ({ ...prev, [ch]: true }));
      try {
        const fresh = await fetchPlaylists(ch);
        if (fresh.length === 0 || samePlaylists(cur.value, fresh)) {
          return 'same';
        }
        prefs.savePlaylists(ch, fresh);
        setPlaylistsByCh((prev) => ({ ...prev, [ch]: { kind: 'ok', value: fresh } }));
        return 'updated';
      } catch {
        return 'err';
      } finally {
        setPlRefreshing((prev) => ({ ...prev, [ch]: false }));
      }
    },
    [ensurePlaylists, playlistsByCh],
  );

  const refreshVisibleChannels = useCallback(async () => {
    const targets: ChannelId[] =
      channelFilter === 'all' ? [ChannelId.SHORT, ChannelId.LONG] : [channelFilter];
    if (targets.some((ch) => plRefreshing[ch])) return;
    const results = await Promise.all(targets.map((ch) => refreshChannel(ch)));
    if (results.includes('updated')) showToast('Synced with YouTube');
    else if (results.every((r) => r === 'err')) showToast("Couldn't reach YouTube");
    else showToast('Up to date');
  }, [channelFilter, plRefreshing, refreshChannel, showToast]);

  // Open a curated CatalogGroup instantaneously (using CSV catalog!)
  const openGroup = useCallback(
    (g: CatalogGroup, seriesKey: string | null = null) => {
      const url = catalogGroupUrl(g);
      const tagged: TaggedPlaylist = {
        url,
        name: g.bn,
        count: g.count,
        thumb: ytThumbUrl(g.thumbId),
        channel: catalogGroupChannel(g),
        channelLabel: catalogGroupLabel(g),
        catalogGroup: g,
      };
      setCollection({ playlist: tagged, seriesKey });

      if (catalog) {
        const vids = catalogVideosForGroup(catalog, g);
        if (vids.length > 0) {
          setVideosByUrl((prev) => ({ ...prev, [url]: { kind: 'ok', value: vids } }));
          prefs.saveVideos(url, vids);
          probePlaylistVideos(vids);
          return;
        }
      }

      if (url.startsWith('http')) {
        setVideosByUrl((prev) => ({ ...prev, [url]: { kind: 'loading' } }));
        void fetchVideos(url)
          .then((fresh) => {
            if (fresh.length > 0) prefs.saveVideos(url, fresh);
            setVideosByUrl((prev) => ({ ...prev, [url]: { kind: 'ok', value: fresh } }));
            probePlaylistVideos(fresh);
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            setVideosByUrl((prev) => ({ ...prev, [url]: { kind: 'err', message: msg } }));
          });
      }
    },
    [catalog, probePlaylistVideos],
  );

  const openPlaylist = useCallback(
    async (p: TaggedPlaylist, seriesKey: string | null = null) => {
      if (p.catalogGroup) {
        openGroup(p.catalogGroup, seriesKey);
        return;
      }
      setCollection({ playlist: p, seriesKey });
      const existing = videosByUrl[p.url];
      if (existing?.kind === 'ok' && existing.value.length > 0) {
        probePlaylistVideos(existing.value);
        return;
      }
      const cached = prefs.cachedVideos(p.url);
      if (cached && cached.length > 0) {
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: cached } }));
        probePlaylistVideos(cached);
        return;
      }
      setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'loading' } }));
      try {
        const fresh = await fetchVideos(p.url);
        if (fresh.length > 0) prefs.saveVideos(p.url, fresh);
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: fresh } }));
        probePlaylistVideos(fresh);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'err', message: msg } }));
      }
    },
    [openGroup, probePlaylistVideos, videosByUrl],
  );

  const refreshPlaylist = useCallback(
    async (p: TaggedPlaylist) => {
      if (vidRefreshing[p.url]) return;
      if (!p.url.startsWith('http')) {
        showToast('Curated collection is up to date');
        return;
      }
      const cur = videosByUrl[p.url];
      setVidRefreshing((prev) => ({ ...prev, [p.url]: true }));
      try {
        const fresh = await fetchVideos(p.url);
        if (fresh.length === 0 || (cur?.kind === 'ok' && sameVideos(cur.value, fresh))) {
          showToast('Up to date');
        } else {
          prefs.saveVideos(p.url, fresh);
          setVideosByUrl((prev) => ({ ...prev, [p.url]: { kind: 'ok', value: fresh } }));
          probePlaylistVideos(fresh);
          showToast('Updated from YouTube');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`Couldn't refresh: ${msg}`);
      } finally {
        setVidRefreshing((prev) => ({ ...prev, [p.url]: false }));
      }
    },
    [probePlaylistVideos, showToast, vidRefreshing, videosByUrl],
  );

  // ---- Downloads Queue (max 2 concurrent) ----
  const dlQueueRef = useRef<Array<{ video: VideoStub; playlist: PlaylistStub | null; ch: ChannelId }>>([]);
  const dlActiveRef = useRef(0);

  const runDownload = useCallback(
    async (v: VideoStub, playlist: PlaylistStub | null, ch: ChannelId) => {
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

        let audioMime = 'audio/mp4';
        let audioSize = 0;
        let audioBlob: Blob | null = null;
        let localAudioPath: string | null = null;

        if (nativeBridge.hasAudioDownloader()) {
          setDl({ progress: 0, stage: 'Downloading audio' });
          const res = await nativeBridge.downloadAudio(v.id, compact, (progress) => {
            setDl({ progress, stage: 'Downloading audio' });
          });
          if (!res.ok || !res.path) {
            throw new Error(res.error || 'Download failed');
          }
          localAudioPath = res.path;
          audioMime = res.mime || 'audio/mp4';
          audioSize = Number(res.size || 0);
          audioBlob = new Blob([], { type: audioMime });
        } else {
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
          audioMime = audioRes.headers.get('content-type') || 'audio/mp4';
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
          audioBlob = new Blob(blobParts, { type: audioMime });
          if (audioBlob.size === 0) throw new Error('Empty audio response');
          audioSize = audioBlob.size;
        }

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
          channel: v.uploader || channelById(ch).title,
          durationSec: v.durationSec,
          thumb: v.thumb,
          audioMime,
          audioSize,
          hasCaptions: parsedCues.length > 0,
          captionLang,
          downloadedAt: Date.now(),
          playlist: playlist?.name ?? null,
          playlistUrl: playlist?.url ?? null,
          hasLocalThumb: Boolean(thumbBlob),
          localAudioPath,
        };

        await idbLibrary.save(ep, audioBlob, parsedCues, thumbBlob);
        setLibrary((prev) => [ep, ...prev.filter((e) => e.id !== ep.id)]);
        if (thumbBlob) {
          const url = URL.createObjectURL(thumbBlob);
          setThumbUrls((prev) => ({ ...prev, [ep.id]: url }));
        }
        setDl(null);
        haptics.confirm();
        showToast('Saved offline');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setDl({ progress: null, stage: 'Failed', error: msg });
        haptics.warn();
      }
    },
    [compact, showToast],
  );

  const pumpDownloads = useCallback(() => {
    while (dlActiveRef.current < 2 && dlQueueRef.current.length > 0) {
      const next = dlQueueRef.current.shift()!;
      dlActiveRef.current++;
      void runDownload(next.video, next.playlist, next.ch).finally(() => {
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
      const ch = collection?.playlist.channel ?? ChannelId.SHORT;
      setDownloads((prev) => ({ ...prev, [v.id]: { progress: null, stage: 'Queued' } }));
      dlQueueRef.current.push({ video: v, playlist, ch });
      pumpDownloads();
    },
    [collection?.playlist.channel, downloads, libraryById, pumpDownloads],
  );

  const queueDownloadAll = useCallback(
    (videos: VideoStub[], playlist: PlaylistStub) => {
      videos.forEach((v) => queueDownload(v, playlist));
      showToast(`Queued ${videos.length} episodes`);
    },
    [queueDownload, showToast],
  );

  const deleteEpisode = useCallback(
    async (ep: Episode) => {
      engine.stopIfPlaying(ep.id);
      if (ep.localAudioPath) nativeBridge.deleteAudio(ep.localAudioPath);
      else nativeBridge.deleteAudio(ep.id);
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
      showToast('Removed offline download');
    },
    [engine, showToast, thumbUrls],
  );

  const deleteAllDownloads = useCallback(async () => {
    library.forEach((ep) => engine.stopIfPlaying(ep.id));
    nativeBridge.clearAllAudio();
    await idbLibrary.clearAll();
    Object.values(thumbUrls).forEach((u) => URL.revokeObjectURL(u));
    setLibrary([]);
    setThumbUrls({});
    showToast('All downloads deleted');
  }, [engine, library, showToast, thumbUrls]);

  // ---- Play helper (builds multi-part story queue when applicable) ----
  const buildQueueForVideo = useCallback(
    (video: VideoStub, playlist: PlaylistStub | null, fallbackChannel: ChannelId): QueueTrack[] => {
      const playlistUrl = playlist?.url ?? null;
      const activeList = playlistUrl
        ? (videosByUrl[playlistUrl]?.kind === 'ok'
            ? (videosByUrl[playlistUrl] as { kind: 'ok'; value: VideoStub[] }).value
            : prefs.cachedVideos(playlistUrl))
        : null;
      if (activeList && activeList.length > 0) {
        const series = groupStories(activeList).find(
          (item): item is SeriesStory =>
            item.kind === 'series' && item.parts.some((p) => p.video.id === video.id),
        );
        if (series && series.parts.length >= 2) {
          return series.parts.map((p) => {
            const ep = libraryById[p.video.id];
            return {
              id: p.video.id,
              title: p.video.title,
              channel: ep?.channel || p.video.uploader || channelById(fallbackChannel).title,
              playlist: ep?.playlist ?? playlist?.name ?? null,
              playlistUrl: ep?.playlistUrl ?? playlistUrl,
              durationSec: ep?.durationSec || p.video.durationSec,
              thumb: ep?.thumb || p.video.thumb,
              isLocal: Boolean(ep),
              localAudioPath: ep?.localAudioPath ?? null,
            };
          });
        }
      }
      const ep = libraryById[video.id];
      return [
        {
          id: video.id,
          title: ep?.title || video.title,
          channel: ep?.channel || video.uploader || channelById(fallbackChannel).title,
          playlist: ep?.playlist ?? playlist?.name ?? null,
          playlistUrl: ep?.playlistUrl ?? playlistUrl,
          durationSec: ep?.durationSec || video.durationSec,
          thumb: ep?.thumb || video.thumb,
          isLocal: Boolean(ep),
          localAudioPath: ep?.localAudioPath ?? null,
        },
      ];
    },
    [libraryById, videosByUrl],
  );

  const handlePlayVideo = useCallback(
    (video: VideoStub, playlist: PlaylistStub) => {
      const ch = collection?.playlist.channel ?? ChannelId.SHORT;
      const q = buildQueueForVideo(video, playlist, ch);
      engine.playQueue(q, video.id);
      openPlayer();
    },
    [buildQueueForVideo, collection?.playlist.channel, engine, openPlayer],
  );

  const handlePlayEpisodeId = useCallback(
    (id: string) => {
      const ep = libraryById[id];
      const hist = history.find((h) => h.id === id);
      const catVid = catalog?.videos[id];
      if (!ep && !hist && !catVid) return;
      const asVideo: VideoStub = {
        id,
        url: `https://www.youtube.com/watch?v=${id}`,
        title: ep?.title || hist?.title || catVid?.t || '',
        durationSec: ep?.durationSec || hist?.durationSec || catVid?.d || 0,
        thumb: ep?.thumb || hist?.thumb || ytThumbUrl(id),
        uploader: ep?.channel || hist?.channel || catVid?.w || catVid?.u || '',
      };
      const plUrl = ep?.playlistUrl ?? hist?.playlistUrl ?? null;
      const plName = ep?.playlist ?? hist?.playlist ?? '';
      const fakePl = plUrl
        ? { url: plUrl, name: plName, count: 0, thumb: asVideo.thumb }
        : null;
      const q = buildQueueForVideo(asVideo, fakePl, ChannelId.SHORT);
      engine.playQueue(q, id);
      openPlayer();
    },
    [buildQueueForVideo, catalog, engine, history, libraryById, openPlayer],
  );

  const toggleCompleted = useCallback(
    (item: HistoryEntry, done: boolean) => {
      prefs.setCompleted(item.id, done);
      if (done) {
        prefs.setPosition(item.id, 0);
      }
      prefs.setLastPlayed(item.id, Date.now());
      prefs.upsertHistory({
        ...item,
        positionMs: done ? 0 : item.positionMs,
        completed: done,
        lastPlayedAt: Date.now(),
      });
      bumpProgress();
      showToast(done ? 'Marked as completed' : 'Marked as unfinished');
    },
    [bumpProgress, showToast],
  );

  const storyKeyFor = useCallback((playlistUrl: string, videoId: string): string | null => {
    const cached = prefs.cachedVideos(playlistUrl);
    if (!cached || cached.length === 0) return null;
    const series = groupStories(cached).find(
      (item): item is SeriesStory =>
        item.kind === 'series' && item.parts.some((p) => p.video.id === videoId),
    );
    return series?.key ?? null;
  }, []);

  const openCurrentLocation = useCallback(() => {
    const cur = engine.currentTrack;
    if (!cur?.playlistUrl) return;
    if (catalog) {
      const groups = [
        ...catalog.writers,
        ...catalog.series,
        ...catalog.novels,
        ...catalog.genres,
        ...catalog.anthologies,
      ];
      const match = groups.find(
        (g) => catalogGroupUrl(g) === cur.playlistUrl || g.playlistUrl === cur.playlistUrl,
      );
      if (match) {
        openGroup(match, storyKeyFor(cur.playlistUrl, cur.id));
        closePlayer();
        return;
      }
    }
    for (const ch of CHANNELS) {
      const st = playlistsByCh[ch.id];
      const list = st.kind === 'ok' ? st.value : prefs.cachedPlaylists(ch.id);
      const pl = list?.find((p) => p.url === cur.playlistUrl);
      if (pl) {
        const sKey = storyKeyFor(pl.url, cur.id);
        const tagged: TaggedPlaylist = {
          ...pl,
          channel: ch.id,
          channelLabel: tagChannelLabel(ch.id),
        };
        void openPlaylist(tagged, sKey);
        closePlayer();
        return;
      }
    }
  }, [catalog, closePlayer, engine.currentTrack, openGroup, openPlaylist, playlistsByCh, storyKeyFor]);

  // ---- GitHub App Updates ----
  const [updateState, setUpdateState] = useState<UpdateState>({ kind: 'idle' });
  const [showUpdateOverlay, setShowUpdateOverlay] = useState(false);

  const checkUpdates = useCallback(async () => {
    setUpdateState({ kind: 'checking' });
    try {
      const rel = await checkLatestRelease();
      if (rel) {
        setUpdateState({ kind: 'available', info: rel });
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

  // ---- Unified Back Navigation (Android Back Gesture + Browser Back Button) ----
  const handleBackAction = useCallback((): boolean => {
    if (showPlayer && playerBackRef.current?.()) {
      haptics.tick();
      return true;
    }
    if (showUpdateOverlay) {
      haptics.tick();
      setShowUpdateOverlay(false);
      return true;
    }
    if (showPlayer && !playerClosing) {
      haptics.tick();
      closePlayer();
      return true;
    }
    if (showPlayer && playerClosing) {
      return true;
    }
    if (collection?.seriesKey) {
      haptics.tick();
      setCollection({ playlist: collection.playlist, seriesKey: null });
      return true;
    }
    if (collection) {
      haptics.tick();
      setCollection(null);
      return true;
    }
    if (route !== 'discover' || routeStack.length > 0) {
      haptics.tick();
      const prev = routeStack[routeStack.length - 1] ?? 'discover';
      setRouteStack((s) => s.slice(0, -1));
      setRoute(prev);
      return true;
    }
    return false;
  }, [closePlayer, collection, playerClosing, route, routeStack, showPlayer, showUpdateOverlay]);

  useEffect(() => {
    window.__gkHandleBack = () => (handleBackAction() ? 'handled' : 'exit');
    return () => {
      delete window.__gkHandleBack;
    };
  }, [handleBackAction]);

  // Web browser history sync so Back button works seamlessly in web previews too
  const depthKey = `${showUpdateOverlay ? 1 : 0}:${showPlayer ? 1 : 0}:${collection ? 1 : 0}:${collection?.seriesKey || ''}:${route}`;
  const lastDepthKeyRef = useRef(depthKey);
  const handlingPopRef = useRef(false);

  useEffect(() => {
    if (handlingPopRef.current) {
      handlingPopRef.current = false;
      lastDepthKeyRef.current = depthKey;
      return;
    }
    if (lastDepthKeyRef.current !== depthKey) {
      lastDepthKeyRef.current = depthKey;
      if (depthKey !== '0:0:0::discover') {
        try {
          window.history.pushState({ gk: depthKey }, '');
        } catch {
          // ignore
        }
      }
    }
  }, [depthKey]);

  useEffect(() => {
    const onPopState = () => {
      if (handleBackAction()) {
        handlingPopRef.current = true;
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleBackAction]);

  const collectionEnv: CollectionEnv = useMemo(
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

  const downloadsBytes = useMemo(
    () => library.reduce((sum, ep) => sum + (ep.audioSize || 0), 0),
    [library],
  );

  const anyPlaylistRefreshing = plRefreshing[ChannelId.SHORT] || plRefreshing[ChannelId.LONG];
  const hasMiniPlayer = Boolean(engine.currentTrack);

  return (
    <div style={rootThemeStyle} className="h-full w-full">
      {/* Hidden YouTube IFrame container kept outside device frame clipping */}
      <div
        ref={engine.ytHostRef}
        aria-hidden="true"
        className="fixed -left-[9999px] -top-[9999px] w-[320px] h-[180px] pointer-events-none opacity-0"
      />

      <Pixel8aFrame isDark={isDark}>
        <div
          ref={stageRef}
          className="h-full w-full overflow-hidden flex relative"
          style={{
            backgroundColor: 'var(--md-background)',
            color: 'var(--md-on-background)',
          }}
        >
          {/* Desktop Expressive Navigation Rail (hidden automatically inside Pixel 8a frame) */}
          <DesktopNavRail
            route={route}
            onSelect={selectRoute}
            isDark={isDark}
            onToggleTheme={() => setThemeMode(isDark ? 1 : 2)}
          />

          {/* Main Content Stage */}
          <div
            className="flex-1 min-w-0 min-h-0 flex flex-col relative"
            style={
              collectionThemeStyle
                ? {
                    ...collectionThemeStyle,
                    backgroundColor: 'var(--md-surface)',
                    color: 'var(--md-on-surface)',
                  }
                : undefined
            }
          >
            <main className="flex-1 min-h-0 flex flex-col">
              {collection ? (
                <CollectionView
                  playlist={collection.playlist}
                  subtitleLabel={collection.playlist.channelLabel}
                  state={videosByUrl[collection.playlist.url] || { kind: 'loading' }}
                  seriesKey={collection.seriesKey}
                  refreshing={Boolean(vidRefreshing[collection.playlist.url])}
                  env={collectionEnv}
                  onBack={() => {
                    if (collection.seriesKey) {
                      setCollection({ playlist: collection.playlist, seriesKey: null });
                    } else {
                      setCollection(null);
                    }
                  }}
                  onRefresh={() => void refreshPlaylist(collection.playlist)}
                  onOpenSeries={(seriesKey) =>
                    setCollection({ playlist: collection.playlist, seriesKey })
                  }
                  onDownloadAll={queueDownloadAll}
                  onDownload={queueDownload}
                  onPlay={handlePlayVideo}
                  onDelete={(ep) => void deleteEpisode(ep)}
                />
              ) : route === 'discover' ? (
                <DiscoverView
                  greeting={greeting}
                  catalog={catalog}
                  catalogLoading={catalogLoading}
                  channelFilter={channelFilter}
                  onChannelFilter={setChannelFilter}
                  refreshing={anyPlaylistRefreshing}
                  library={library}
                  history={history}
                  thumbUrls={thumbUrls}
                  playingId={engine.ui.id}
                  isPlaying={engine.ui.playing}
                  positionMs={engine.ui.positionMs}
                  getSavedPosition={(id) => prefs.getPosition(id)}
                  getLastPlayed={(id) => prefs.getLastPlayed(id)}
                  isCompleted={(id) => prefs.isCompleted(id)}
                  onRefresh={() => void refreshVisibleChannels()}
                  onOpenGroup={(g) => openGroup(g, null)}
                  onOpenExplore={openExploreCategory}
                  onPlayEpisodeId={handlePlayEpisodeId}
                />
              ) : route === 'writers' ? (
                <WritersView
                  key={exploreCategory}
                  catalog={catalog}
                  loading={catalogLoading}
                  initialCategory={exploreCategory}
                  onOpenGroup={(g) => openGroup(g, null)}
                />
              ) : route === 'library' ? (
                <LibraryView
                  library={library}
                  history={history}
                  thumbUrls={thumbUrls}
                  playingId={engine.ui.id}
                  isPlaying={engine.ui.playing}
                  positionMs={engine.ui.positionMs}
                  getSavedPosition={(id) => prefs.getPosition(id)}
                  getLastPlayed={(id) => prefs.getLastPlayed(id)}
                  isCompleted={(id) => prefs.isCompleted(id)}
                  onPlay={handlePlayEpisodeId}
                  onDelete={(ep) => void deleteEpisode(ep)}
                  onToggleCompleted={toggleCompleted}
                  onBrowseDiscover={() => selectRoute('discover')}
                />
              ) : (
                <SettingsPage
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
                  onViewUpdate={() => setShowUpdateOverlay(true)}
                  onDeleteAllDownloads={() => void deleteAllDownloads()}
                  onClearCache={() => {
                    prefs.clearBrowseCache();
                    showToast('Browse cache cleared');
                  }}
                />
              )}
            </main>

            {/* Bottom Dock: Expressive Mini Player + Mobile Floating Navigation Toolbar */}
            <div
              className={`shrink-0 px-3 flex flex-col gap-2 z-30 ${
                hasMiniPlayer ? 'pt-1.5 pb-2.5' : 'pb-2.5'
              }`}
              style={{
                background:
                  'linear-gradient(to top, var(--md-background) 68%, transparent)',
              }}
            >
              {engine.currentTrack && (
                <ExpressiveMiniPlayer
                  containerRef={miniPlayerRef}
                  hidden={showPlayer && !playerClosing}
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
                  hasNext={engine.ui.hasNext}
                  positionMs={engine.ui.positionMs}
                  durationMs={engine.ui.durationMs}
                  sleepLabel={sleepTimer.badgeLabel}
                  onToggle={engine.toggle}
                  onNext={engine.next}
                  onOpen={openPlayer}
                />
              )}
              <MobileFloatingNav route={route} onSelect={selectRoute} />
            </div>
          </div>

          {/* Full-Screen Split-Stage Expressive Player (scoped inside Pixel 8a viewport!) */}
          {showPlayer && engine.currentTrack && (
            <ExpressivePlayer
              track={engine.currentTrack}
              queue={engine.queue}
              localThumbUrl={thumbUrls[engine.currentTrack.id]}
              thumbUrls={thumbUrls}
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
              sleepTimer={sleepTimer}
              anchorRect={playerAnchorRect}
              isClosing={playerClosing}
              onCloseComplete={() => {
                setShowPlayer(false);
                setPlayerClosing(false);
              }}
              onClose={closePlayer}
              onOpenLocation={openCurrentLocation}
              onToggle={engine.toggle}
              onSeek={engine.seekTo}
              onSkip={engine.skip}
              onPrev={engine.prev}
              onNext={engine.next}
              onSpeed={engine.setSpeed}
              onJumpQueue={(id) => engine.playQueue(engine.queue, id)}
              onRegisterBack={(fn) => {
                playerBackRef.current = fn;
              }}
            />
          )}

          {/* GitHub Update Overlay */}
          <UpdateOverlay
            info={availableRelease}
            onDismiss={() => setShowUpdateOverlay(false)}
          />

          {/* Snackbar Toast */}
          <SnackbarToast message={toast} />
        </div>
      </Pixel8aFrame>
    </div>
  );
};

export default App;
