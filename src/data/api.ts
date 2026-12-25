import type { PlaylistStub, ReleaseInfo, VideoStub } from './models';
import { ChannelId } from './channels';
import { APP_VERSION, UPDATE_REPO } from './models';
import { nativeBridge } from '../utils/nativeBridge';

export function fmtTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function fmtSize(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${Math.floor(bytes / 1_000_000)} MB`;
  if (bytes > 0) return `${Math.max(1, Math.floor(bytes / 1000))} KB`;
  return '0 MB';
}

export function fmtMb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function estimateBytes(durationSec: number, compact: boolean): number {
  return durationSec * (compact ? 8750 : 16000);
}

export function usableSaved(savedMs: number, durationSec: number): number {
  return savedMs > 5000 && savedMs < durationSec * 1000 - 10_000 ? savedMs : 0;
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  // Capacitor Android serves bundled assets from https://localhost (no port)
  return window.location.protocol === 'https:' && window.location.hostname === 'localhost' && window.location.port === '';
}

export function thumbProxyUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;
  if (isNativeApp()) return url;
  return `/api/thumb?url=${encodeURIComponent(url)}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchPlaylists(channel: ChannelId): Promise<PlaylistStub[]> {
  const data = await fetchJson<{ playlists: PlaylistStub[] }>(`/api/playlists?channel=${channel}`);
  return data.playlists;
}

export async function fetchVideos(playlistUrl: string): Promise<VideoStub[]> {
  const data = await fetchJson<{ videos: VideoStub[] }>(
    `/api/playlist?url=${encodeURIComponent(playlistUrl)}`,
  );
  return data.videos;
}

export async function probeCaption(id: string): Promise<boolean | null> {
  if (nativeBridge.hasCaptionFetcher()) {
    return nativeBridge.probeCaption(id);
  }
  if (isNativeApp()) return null;
  try {
    const data = await fetchJson<{ hasBengali: boolean | null }>(
      `/api/caption-probe?id=${encodeURIComponent(id)}`,
    );
    return data.hasBengali;
  } catch {
    return null;
  }
}

export async function fetchCaptions(
  id: string,
): Promise<{ vtt: string; lang: string | null; hasBengali: boolean; source: string }> {
  if (nativeBridge.hasCaptionFetcher()) {
    return nativeBridge.fetchCaptions(id);
  }
  if (isNativeApp()) {
    return { vtt: '', lang: null, hasBengali: false, source: 'none' };
  }
  return fetchJson(`/api/captions?id=${encodeURIComponent(id)}`);
}

export async function fetchBundledIds(): Promise<string[]> {
  if (isNativeApp()) return [];
  try {
    const data = await fetchJson<{ ids: string[] }>('/api/bundled-captions');
    return data.ids;
  } catch {
    return [];
  }
}

export async function fetchBundledVtt(id: string): Promise<string | null> {
  if (isNativeApp()) return null;
  try {
    const res = await fetch(`/api/bundled-captions/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function isNewerVersion(remote: string, local: string): boolean {
  const parse = (v: string) => (v.match(/[0-9]+/g) || []).map((n) => Number.parseInt(n, 10));
  const a = parse(remote);
  const b = parse(local);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export async function checkLatestRelease(): Promise<ReleaseInfo | null> {
  let rel: any = null;
  if (!isNativeApp()) {
    try {
      const data = await fetchJson<{ release: any }>('/api/updates');
      rel = data.release;
    } catch {
      rel = null;
    }
  }
  if (!rel) {
    const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}`);
    rel = await res.json();
  }
  if (!rel || !rel.tag_name) return null;
  if (!isNewerVersion(String(rel.tag_name), APP_VERSION)) return null;
  const assets: any[] = Array.isArray(rel.assets) ? rel.assets : [];
  const apk = assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
  return {
    version: String(rel.tag_name).replace(/^v/, ''),
    title: rel.name?.trim() || String(rel.tag_name),
    notes: String(rel.body || '').trim(),
    apkUrl: apk?.browser_download_url || rel.html_url || '',
    sizeBytes: Number(apk?.size || 0),
    pageUrl: String(rel.html_url || ''),
  };
}
