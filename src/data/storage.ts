import type { Cue, Episode, HistoryEntry, PlaylistStub, VideoStub } from './models';
import { ChannelId } from './channels';

const KEYS = {
  theme: 'gk_theme',
  artworkColors: 'gk_artwork_colors',
  compact: 'gk_compact',
  captions: 'gk_captions_index',
  positions: 'gk_positions',
  completed: 'gk_completed',
  lastPlayed: 'gk_last_played',
  history: 'gk_history',
  seeds: 'gk_color_seeds',
  playlistsPrefix: 'gk_playlists_',
  videosPrefix: 'gk_videos_',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private mode
  }
}

export interface StoredSettings {
  /** 0 = system, 1 = light, 2 = dark */
  theme: number;
  /** true = colours follow artwork; false = default app palette */
  artworkColors: boolean;
  /** false = best audio (~128 kbps), true = compact Opus (~70 kbps) */
  compact: boolean;
}

export const prefs = {
  getSettings(): StoredSettings {
    return {
      theme: readJson<number>(KEYS.theme, 0),
      artworkColors: readJson<boolean>(KEYS.artworkColors, true),
      compact: readJson<boolean>(KEYS.compact, false),
    };
  },
  setTheme(mode: number) {
    writeJson(KEYS.theme, mode);
  },
  setArtworkColors(on: boolean) {
    writeJson(KEYS.artworkColors, on);
  },
  setCompact(on: boolean) {
    writeJson(KEYS.compact, on);
  },

  getCaptionIndex(): Record<string, boolean> {
    return readJson<Record<string, boolean>>(KEYS.captions, {});
  },
  setCaptionIndex(id: string, has: boolean) {
    const map = this.getCaptionIndex();
    map[id] = has;
    writeJson(KEYS.captions, map);
  },

  getPosition(id: string): number {
    return readJson<Record<string, number>>(KEYS.positions, {})[id] ?? 0;
  },
  setPosition(id: string, ms: number) {
    const map = readJson<Record<string, number>>(KEYS.positions, {});
    map[id] = ms;
    writeJson(KEYS.positions, map);
  },

  isCompleted(id: string): boolean {
    return Boolean(readJson<Record<string, boolean>>(KEYS.completed, {})[id]);
  },
  setCompleted(id: string, done: boolean) {
    const map = readJson<Record<string, boolean>>(KEYS.completed, {});
    map[id] = done;
    writeJson(KEYS.completed, map);
  },

  getLastPlayed(id: string): number {
    return readJson<Record<string, number>>(KEYS.lastPlayed, {})[id] ?? 0;
  },
  setLastPlayed(id: string, ts: number) {
    const map = readJson<Record<string, number>>(KEYS.lastPlayed, {});
    map[id] = ts;
    writeJson(KEYS.lastPlayed, map);
  },

  getHistory(): HistoryEntry[] {
    const list = readJson<HistoryEntry[]>(KEYS.history, []);
    return list.sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0));
  },
  upsertHistory(entry: HistoryEntry) {
    const list = readJson<HistoryEntry[]>(KEYS.history, []);
    const idx = list.findIndex((x) => x.id === entry.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...entry };
    } else {
      list.unshift(entry);
    }
    // Keep up to 150 most recent episodes so storage stays fast and compact
    const trimmed = list
      .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
      .slice(0, 150);
    writeJson(KEYS.history, trimmed);
  },
  removeHistory(id: string) {
    const list = readJson<HistoryEntry[]>(KEYS.history, []).filter((x) => x.id !== id);
    writeJson(KEYS.history, list);
  },

  getSeed(key: string): number | null | undefined {
    const map = readJson<Record<string, number>>(KEYS.seeds, {});
    if (!(key in map)) return undefined;
    return map[key] === 0 ? null : map[key];
  },
  setSeed(key: string, argb: number | null) {
    const map = readJson<Record<string, number>>(KEYS.seeds, {});
    map[key] = argb ?? 0;
    writeJson(KEYS.seeds, map);
  },

  cachedPlaylists(ch: ChannelId): PlaylistStub[] | null {
    return readJson<PlaylistStub[] | null>(KEYS.playlistsPrefix + ch, null);
  },
  savePlaylists(ch: ChannelId, list: PlaylistStub[]) {
    writeJson(KEYS.playlistsPrefix + ch, list);
  },

  listKey(url: string): string {
    const m = url.match(/list=([\w-]+)/);
    return m ? m[1] : String(url.length) + '_' + btoa(url).replace(/[^a-zA-Z0-9]/g, '').slice(-12);
  },
  cachedVideos(url: string): VideoStub[] | null {
    return readJson<VideoStub[] | null>(KEYS.videosPrefix + this.listKey(url), null);
  },
  saveVideos(url: string, list: VideoStub[]) {
    writeJson(KEYS.videosPrefix + this.listKey(url), list);
  },

  browseCacheBytes(): number {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(KEYS.playlistsPrefix) || k.startsWith(KEYS.videosPrefix) || k === KEYS.seeds)) {
        bytes += (localStorage.getItem(k)?.length ?? 0) * 2;
      }
    }
    return bytes;
  },
  clearBrowseCache() {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(KEYS.playlistsPrefix) || k.startsWith(KEYS.videosPrefix) || k === KEYS.seeds)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  },
};

// ---------------- IndexedDB Offline Library ----------------

const DB_NAME = 'golpokothon-library';
const DB_VERSION = 1;
const STORE_META = 'episodes';
const STORE_AUDIO = 'audio';
const STORE_CUES = 'captions';
const STORE_THUMB = 'thumbs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_AUDIO)) db.createObjectStore(STORE_AUDIO);
      if (!db.objectStoreNames.contains(STORE_CUES)) db.createObjectStore(STORE_CUES);
      if (!db.objectStoreNames.contains(STORE_THUMB)) db.createObjectStore(STORE_THUMB);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const idbLibrary = {
  async list(): Promise<Episode[]> {
    const db = await openDb();
    const tx = db.transaction(STORE_META, 'readonly');
    const all = (await idbReq(tx.objectStore(STORE_META).getAll())) as Episode[];
    db.close();
    return all.sort((a, b) => b.downloadedAt - a.downloadedAt);
  },

  async save(ep: Episode, audioBlob: Blob, cues: Cue[], thumbBlob?: Blob | null): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_AUDIO, STORE_CUES, STORE_THUMB], 'readwrite');
      tx.objectStore(STORE_AUDIO).put(audioBlob, ep.id);
      tx.objectStore(STORE_CUES).put(cues, ep.id);
      if (thumbBlob) tx.objectStore(STORE_THUMB).put(thumbBlob, ep.id);
      tx.objectStore(STORE_META).put(ep);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  },

  async updateMeta(ep: Episode): Promise<void> {
    const db = await openDb();
    const tx = db.transaction(STORE_META, 'readwrite');
    await idbReq(tx.objectStore(STORE_META).put(ep));
    db.close();
  },

  async setCaptions(ep: Episode, cues: Cue[], lang: string): Promise<Episode> {
    const updated: Episode = { ...ep, hasCaptions: cues.length > 0, captionLang: lang };
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_CUES], 'readwrite');
      tx.objectStore(STORE_CUES).put(cues, ep.id);
      tx.objectStore(STORE_META).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return updated;
  },

  async getAudio(id: string): Promise<Blob | null> {
    const db = await openDb();
    const tx = db.transaction(STORE_AUDIO, 'readonly');
    const blob = (await idbReq(tx.objectStore(STORE_AUDIO).get(id))) as Blob | undefined;
    db.close();
    return blob ?? null;
  },

  async getCues(id: string): Promise<Cue[]> {
    const db = await openDb();
    const tx = db.transaction(STORE_CUES, 'readonly');
    const cues = (await idbReq(tx.objectStore(STORE_CUES).get(id))) as Cue[] | undefined;
    db.close();
    return cues ?? [];
  },

  async getThumb(id: string): Promise<Blob | null> {
    const db = await openDb();
    const tx = db.transaction(STORE_THUMB, 'readonly');
    const blob = (await idbReq(tx.objectStore(STORE_THUMB).get(id))) as Blob | undefined;
    db.close();
    return blob ?? null;
  },

  async remove(id: string): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_AUDIO, STORE_CUES, STORE_THUMB], 'readwrite');
      tx.objectStore(STORE_META).delete(id);
      tx.objectStore(STORE_AUDIO).delete(id);
      tx.objectStore(STORE_CUES).delete(id);
      tx.objectStore(STORE_THUMB).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  },

  async clearAll(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_AUDIO, STORE_CUES, STORE_THUMB], 'readwrite');
      tx.objectStore(STORE_META).clear();
      tx.objectStore(STORE_AUDIO).clear();
      tx.objectStore(STORE_CUES).clear();
      tx.objectStore(STORE_THUMB).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  },
};
