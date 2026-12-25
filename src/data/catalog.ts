import type { VideoStub } from './models';
import { ChannelId } from './channels';

export type CatalogKind = 'writer' | 'series' | 'genre' | 'novel' | 'anthology';

export interface CatalogVideo {
  id: string;
  /** Original YouTube video title */
  t: string;
  /** Duration in seconds */
  d: number;
  /** 'short' (@kollol2.0) or 'long' (@kollol) */
  ch: 'short' | 'long';
  /** Uploader channel name */
  u?: string;
  /** Clean Bengali story title */
  sb?: string;
  /** Canonical writer Bengali name */
  w?: string;
  /** Writer ID */
  wid?: string;
  /** Episode number for multi-part stories */
  ep?: number;
  /** Total episodes for multi-part stories */
  tot?: number;
}

export interface CatalogGroup {
  id: string;
  bn: string;
  en: string;
  subtitle?: string;
  kind: CatalogKind;
  count: number;
  shortCount: number;
  longCount: number;
  thumbId: string;
  playlistUrl?: string;
  ids: string[];
}

export interface CuratedCatalog {
  updatedAt: string;
  stats: {
    totalVideos: number;
    writersCount: number;
    seriesCount: number;
    genresCount: number;
    novelsCount: number;
    anthologiesCount: number;
  };
  writers: CatalogGroup[];
  series: CatalogGroup[];
  genres: CatalogGroup[];
  novels: CatalogGroup[];
  anthologies: CatalogGroup[];
  videos: Record<string, CatalogVideo>;
}

let cachedCatalog: CuratedCatalog | null = null;
let inflight: Promise<CuratedCatalog> | null = null;

export function loadCatalog(): Promise<CuratedCatalog> {
  if (cachedCatalog) return Promise.resolve(cachedCatalog);
  if (inflight) return inflight;
  inflight = fetch('/data/catalog.json')
    .then((r) => {
      if (!r.ok) throw new Error(`Catalog HTTP ${r.status}`);
      return r.json() as Promise<CuratedCatalog>;
    })
    .then((data) => {
      cachedCatalog = data;
      return data;
    })
    .catch((err) => {
      inflight = null;
      throw err;
    });
  return inflight;
}

export function ytThumbUrl(videoId: string | undefined | null): string | null {
  if (!videoId) return null;
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

export function catalogGroupUrl(g: CatalogGroup): string {
  return g.playlistUrl || `catalog://${g.kind}/${g.id}`;
}

export function catalogGroupChannel(g: CatalogGroup): ChannelId {
  return g.longCount > g.shortCount ? ChannelId.LONG : ChannelId.SHORT;
}

export function catalogGroupLabel(g: CatalogGroup): string {
  if (g.kind === 'writer') {
    if (g.shortCount > 0 && g.longCount > 0) return 'Short & Long';
    return g.longCount > 0 ? 'Long' : 'Short';
  }
  switch (g.kind) {
    case 'series':
      return g.subtitle || 'Series';
    case 'novel':
      return g.subtitle || 'Novel';
    case 'genre':
      return 'Genre';
    case 'anthology':
      return 'Collection';
  }
}

export function catalogVideosForGroup(
  catalog: CuratedCatalog,
  group: CatalogGroup,
): VideoStub[] {
  const out: VideoStub[] = [];
  for (const id of group.ids) {
    const v = catalog.videos[id];
    if (!v) continue;
    out.push({
      id: v.id,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      title: v.t,
      durationSec: v.d,
      thumb: ytThumbUrl(v.id),
      uploader: v.w || v.u || '',
    });
  }
  return out;
}
