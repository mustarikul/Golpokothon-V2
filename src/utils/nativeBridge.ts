export type HapticKind =
  | 'tick'
  | 'tap'
  | 'toggleOn'
  | 'toggleOff'
  | 'confirm'
  | 'warn'
  | 'drag'
  | 'longPress';

export interface NativeDownloadResult {
  ok: boolean;
  path?: string;
  mime?: string;
  size?: number;
  error?: string;
}

export interface NativeStreamResult {
  ok: boolean;
  url?: string;
  mime?: string;
  error?: string;
}

export interface NativeCaptionResult {
  vtt: string;
  lang: string | null;
  hasBengali: boolean;
  source: string;
}

export interface NativeMediaState {
  playing: boolean;
  title: string;
  artist: string;
  thumb: string;
  positionMs: number;
  durationMs: number;
  hasPrev: boolean;
  hasNext: boolean;
}

interface GolpokothonNativeApi {
  performHaptic?: (kind: string) => void;
  downloadAudio?: (reqId: string, videoId: string, compact: boolean) => void;
  deleteAudio?: (pathOrId: string) => boolean;
  clearAllAudio?: () => boolean;
  resolveAudioUrl?: (reqId: string, videoId: string, compact: boolean) => void;
  fetchCaptions?: (reqId: string, videoId: string) => void;
  probeCaption?: (reqId: string, videoId: string) => void;
  updatePlaybackState?: (json: string) => void;
  stopPlaybackService?: () => void;
  setPlaybackActive?: (active: boolean) => void;
  requestNotificationPermission?: () => void;
  toLocalFileUrl?: (absolutePath: string) => string;
}

type DownloadProgressCb = (progress: number | null, received: number, total: number) => void;
type PendingResolver<T> = {
  resolve: (value: T) => void;
  onProgress?: DownloadProgressCb;
};

declare global {
  interface Window {
    GolpokothonNative?: GolpokothonNativeApi;
    __gkNative?: {
      onDownloadProgress: (reqId: string, progress: number, received: number, total: number) => void;
      onDownloadComplete: (reqId: string, resultJson: string) => void;
      onStreamResolved: (reqId: string, resultJson: string) => void;
      onCaptionsResult: (reqId: string, resultJson: string) => void;
      onProbeResult: (reqId: string, hasBengali: string) => void;
    };
    __gkHandleBack?: () => string;
    __gkMediaAction?: (action: string, arg?: number) => void;
  }
}

let reqSeq = 1;
const pendingDownloads = new Map<string, PendingResolver<NativeDownloadResult>>();
const pendingStreams = new Map<string, PendingResolver<NativeStreamResult>>();
const pendingCaptions = new Map<string, PendingResolver<NativeCaptionResult>>();
const pendingProbes = new Map<string, PendingResolver<boolean | null>>();

function ensureCallbacks() {
  if (typeof window === 'undefined') return;
  if (window.__gkNative) return;
  window.__gkNative = {
    onDownloadProgress: (reqId, progress, received, total) => {
      const entry = pendingDownloads.get(reqId);
      entry?.onProgress?.(progress >= 0 ? progress : null, received, total);
    },
    onDownloadComplete: (reqId, resultJson) => {
      const entry = pendingDownloads.get(reqId);
      if (!entry) return;
      pendingDownloads.delete(reqId);
      try {
        entry.resolve(JSON.parse(resultJson) as NativeDownloadResult);
      } catch {
        entry.resolve({ ok: false, error: 'Malformed download response' });
      }
    },
    onStreamResolved: (reqId, resultJson) => {
      const entry = pendingStreams.get(reqId);
      if (!entry) return;
      pendingStreams.delete(reqId);
      try {
        entry.resolve(JSON.parse(resultJson) as NativeStreamResult);
      } catch {
        entry.resolve({ ok: false, error: 'Malformed stream response' });
      }
    },
    onCaptionsResult: (reqId, resultJson) => {
      const entry = pendingCaptions.get(reqId);
      if (!entry) return;
      pendingCaptions.delete(reqId);
      try {
        entry.resolve(JSON.parse(resultJson) as NativeCaptionResult);
      } catch {
        entry.resolve({ vtt: '', lang: null, hasBengali: false, source: 'none' });
      }
    },
    onProbeResult: (reqId, hasBengali) => {
      const entry = pendingProbes.get(reqId);
      if (!entry) return;
      pendingProbes.delete(reqId);
      if (hasBengali === 'true') entry.resolve(true);
      else if (hasBengali === 'false') entry.resolve(false);
      else entry.resolve(null);
    },
  };
}

function getBridge(): GolpokothonNativeApi | null {
  if (typeof window === 'undefined') return null;
  return window.GolpokothonNative ?? null;
}

export const nativeBridge = {
  isAvailable(): boolean {
    return Boolean(getBridge());
  },

  hasAudioDownloader(): boolean {
    return typeof getBridge()?.downloadAudio === 'function';
  },

  hasStreamResolver(): boolean {
    return typeof getBridge()?.resolveAudioUrl === 'function';
  },

  hasCaptionFetcher(): boolean {
    return typeof getBridge()?.fetchCaptions === 'function';
  },

  haptic(kind: HapticKind): boolean {
    const b = getBridge();
    if (typeof b?.performHaptic !== 'function') return false;
    try {
      b.performHaptic(kind);
      return true;
    } catch {
      return false;
    }
  },

  downloadAudio(
    videoId: string,
    compact: boolean,
    onProgress?: DownloadProgressCb,
  ): Promise<NativeDownloadResult> {
    const b = getBridge();
    if (typeof b?.downloadAudio !== 'function') {
      return Promise.resolve({ ok: false, error: 'Native downloader unavailable' });
    }
    ensureCallbacks();
    const reqId = `dl_${reqSeq++}_${Date.now()}`;
    return new Promise((resolve) => {
      pendingDownloads.set(reqId, { resolve, onProgress });
      try {
        b.downloadAudio!(reqId, videoId, compact);
      } catch (err) {
        pendingDownloads.delete(reqId);
        resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    });
  },

  resolveAudioUrl(videoId: string, compact: boolean): Promise<NativeStreamResult> {
    const b = getBridge();
    if (typeof b?.resolveAudioUrl !== 'function') {
      return Promise.resolve({ ok: false, error: 'Native stream resolver unavailable' });
    }
    ensureCallbacks();
    const reqId = `st_${reqSeq++}_${Date.now()}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (pendingStreams.has(reqId)) {
          pendingStreams.delete(reqId);
          resolve({ ok: false, error: 'Stream lookup timed out' });
        }
      }, 15_000);
      pendingStreams.set(reqId, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
      });
      try {
        b.resolveAudioUrl!(reqId, videoId, compact);
      } catch (err) {
        window.clearTimeout(timer);
        pendingStreams.delete(reqId);
        resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    });
  },

  fetchCaptions(videoId: string): Promise<NativeCaptionResult> {
    const b = getBridge();
    if (typeof b?.fetchCaptions !== 'function') {
      return Promise.resolve({ vtt: '', lang: null, hasBengali: false, source: 'none' });
    }
    ensureCallbacks();
    const reqId = `cap_${reqSeq++}_${Date.now()}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (pendingCaptions.has(reqId)) {
          pendingCaptions.delete(reqId);
          resolve({ vtt: '', lang: null, hasBengali: false, source: 'none' });
        }
      }, 18_000);
      pendingCaptions.set(reqId, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
      });
      try {
        b.fetchCaptions!(reqId, videoId);
      } catch {
        window.clearTimeout(timer);
        pendingCaptions.delete(reqId);
        resolve({ vtt: '', lang: null, hasBengali: false, source: 'none' });
      }
    });
  },

  probeCaption(videoId: string): Promise<boolean | null> {
    const b = getBridge();
    if (typeof b?.probeCaption !== 'function') return Promise.resolve(null);
    ensureCallbacks();
    const reqId = `prb_${reqSeq++}_${Date.now()}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (pendingProbes.has(reqId)) {
          pendingProbes.delete(reqId);
          resolve(null);
        }
      }, 10_000);
      pendingProbes.set(reqId, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
      });
      try {
        b.probeCaption!(reqId, videoId);
      } catch {
        window.clearTimeout(timer);
        pendingProbes.delete(reqId);
        resolve(null);
      }
    });
  },

  deleteAudio(pathOrId: string): void {
    try {
      getBridge()?.deleteAudio?.(pathOrId);
    } catch {
      // ignore
    }
  },

  clearAllAudio(): void {
    try {
      getBridge()?.clearAllAudio?.();
    } catch {
      // ignore
    }
  },

  toLocalFileUrl(absolutePath: string): string {
    const b = getBridge();
    if (typeof b?.toLocalFileUrl === 'function') {
      try {
        return b.toLocalFileUrl(absolutePath);
      } catch {
        // fallback below
      }
    }
    const clean = absolutePath.startsWith('/') ? absolutePath : `/${absolutePath}`;
    return `https://localhost/_capacitor_file_${clean}`;
  },

  updatePlaybackState(state: NativeMediaState): void {
    try {
      getBridge()?.updatePlaybackState?.(JSON.stringify(state));
    } catch {
      // ignore
    }
  },

  stopPlaybackService(): void {
    try {
      getBridge()?.stopPlaybackService?.();
    } catch {
      // ignore
    }
  },

  setPlaybackActive(active: boolean): void {
    try {
      getBridge()?.setPlaybackActive?.(active);
    } catch {
      // ignore
    }
  },

  requestNotificationPermission(): void {
    try {
      getBridge()?.requestNotificationPermission?.();
    } catch {
      // ignore
    }
  },
};
