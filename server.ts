import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PAGES = 15;
const UPDATE_REPO = 'mustarikul/Golpokothon-V2';

const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID_VR_UA =
  'com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip';
const IOS_UA = 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';

const CHANNELS: Record<string, { url: string; title: string }> = {
  short: { url: 'https://www.youtube.com/@kollol2.0', title: 'Golpokothon by Kollol 2.0' },
  long: { url: 'https://www.youtube.com/@kollol', title: 'Golpokothon by Kollol' },
};

const ALLOWED_THUMB_HOSTS = new Set([
  'i.ytimg.com',
  'i9.ytimg.com',
  'img.youtube.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
]);

interface PlaylistStub {
  url: string;
  name: string;
  count: number;
  thumb: string | null;
}

interface VideoStub {
  id: string;
  url: string;
  title: string;
  durationSec: number;
  thumb: string | null;
  uploader: string;
}

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name?: { simpleText?: string; runs?: Array<{ text?: string }> };
}

function ytHeaders() {
  return {
    'User-Agent': WEB_UA,
    'Accept-Language': 'en-US,en;q=0.9',
    Cookie: 'SOCS=CAI; CONSENT=YES+1',
  };
}

function friendlyErrorMessage(err: unknown): { message: string; blocked: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  const blocked = /not a bot|captcha|sign in|429|blocked/i.test(raw);
  if (blocked) {
    return {
      message:
        'YouTube is blocking this connection (common on datacenter IPs or VPNs). Try again later or open the story directly on YouTube.',
      blocked: true,
    };
  }
  return { message: raw, blocked: false };
}

function textOf(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (typeof node.content === 'string') return node.content;
  if (Array.isArray(node.runs)) return node.runs.map((r: any) => r?.text ?? '').join('');
  return '';
}

function extractJsonObject(html: string, marker: string): any | null {
  const idx = html.indexOf(marker);
  if (idx < 0) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let escape = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function extractInitialData(html: string): any | null {
  return (
    extractJsonObject(html, 'var ytInitialData =') ||
    extractJsonObject(html, 'window["ytInitialData"] =') ||
    extractJsonObject(html, 'ytInitialData =')
  );
}

function extractPlayerResponse(html: string): any | null {
  return (
    extractJsonObject(html, 'var ytInitialPlayerResponse =') ||
    extractJsonObject(html, 'window["ytInitialPlayerResponse"] =') ||
    extractJsonObject(html, 'ytInitialPlayerResponse =')
  );
}

function extractApiKey(html: string): string | null {
  const m = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  return m ? m[1] : null;
}

function extractClientVersion(html: string): string {
  const m = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
  return m ? m[1] : '2.20250101.00.00';
}

function bestThumb(thumbs: any[] | undefined): string | null {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return null;
  let best: any = null;
  for (const t of thumbs) {
    if (!t?.url) continue;
    if (!best || (t.height ?? 0) > (best.height ?? 0)) best = t;
  }
  if (!best?.url) return null;
  return best.url.startsWith('//') ? `https:${best.url}` : best.url;
}

function parseDurationText(txt: string): number {
  const parts = txt
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

function parseCountText(txt: string): number {
  const normalized = txt.replace(/,/g, '');
  const m = normalized.match(/\d+/);
  return m ? Number.parseInt(m[0], 10) : 0;
}

function findContinuationToken(items: any[]): string | null {
  for (const item of items) {
    const token =
      item?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token ||
      item?.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand
        ?.token;
    if (typeof token === 'string' && token.length > 0) return token;
  }
  return null;
}

function walkCollect(node: any, predicate: (obj: any) => boolean, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const el of node) walkCollect(el, predicate, out);
    return out;
  }
  if (predicate(node)) {
    out.push(node);
    return out;
  }
  for (const key of Object.keys(node)) {
    walkCollect(node[key], predicate, out);
  }
  return out;
}

function parsePlaylistItem(item: any): PlaylistStub | null {
  // Legacy gridPlaylistRenderer / playlistRenderer
  const pr = item?.gridPlaylistRenderer || item?.playlistRenderer;
  if (pr?.playlistId) {
    const name = textOf(pr.title).trim();
    if (!name) return null;
    const count =
      typeof pr.videoCount === 'string'
        ? parseCountText(pr.videoCount)
        : Number(pr.videoCount) || parseCountText(textOf(pr.videoCountText));
    const thumb =
      bestThumb(pr.thumbnail?.thumbnails) ||
      bestThumb(pr.thumbnails?.[0]?.thumbnails) ||
      null;
    return {
      url: `https://www.youtube.com/playlist?list=${pr.playlistId}`,
      name,
      count,
      thumb,
    };
  }

  // Modern lockupViewModel
  const lv = item?.lockupViewModel;
  if (lv?.contentId && (lv.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' || !lv.contentType)) {
    const playlistId: string = lv.contentId;
    if (!playlistId.startsWith('PL') && !playlistId.startsWith('OLAK') && !playlistId.startsWith('UU')) {
      if (lv.contentType !== 'LOCKUP_CONTENT_TYPE_PLAYLIST') return null;
    }
    const name =
      textOf(lv.metadata?.lockupMetadataViewModel?.title).trim();
    if (!name) return null;
    let count = 0;
    const badges = walkCollect(lv, (o) => typeof o.text === 'string' && /video|episode|lesson/i.test(o.text));
    for (const b of badges) {
      const n = parseCountText(b.text);
      if (n > 0) {
        count = n;
        break;
      }
    }
    const imageSources =
      lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ||
      lv.contentImage?.thumbnailViewModel?.image?.sources ||
      [];
    const thumb = bestThumb(imageSources);
    return {
      url: `https://www.youtube.com/playlist?list=${playlistId}`,
      name,
      count,
      thumb,
    };
  }
  return null;
}

function parseVideoItem(item: any): VideoStub | null {
  const vr = item?.playlistVideoRenderer;
  if (vr?.videoId) {
    const id: string = vr.videoId;
    const title = textOf(vr.title).trim();
    if (!title) return null;
    const durationSec =
      Number.parseInt(String(vr.lengthSeconds ?? '0'), 10) ||
      parseDurationText(textOf(vr.lengthText));
    const uploader = textOf(vr.shortBylineText).trim();
    return {
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title,
      durationSec,
      thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      uploader,
    };
  }

  // Modern lockupViewModel (YouTube playlist pages)
  const lv = item?.lockupViewModel || (item?.contentId && item?.contentType ? item : null);
  if (
    lv?.contentId &&
    (lv.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' ||
      (!lv.contentType && /^[\w-]{11}$/.test(lv.contentId)))
  ) {
    const id: string = lv.contentId;
    const lm = lv.metadata?.lockupMetadataViewModel;
    const title = textOf(lm?.title).trim();
    if (!title) return null;

    let durationSec = 0;
    const overlays: any[] = lv.contentImage?.thumbnailViewModel?.overlays || [];
    for (const ov of overlays) {
      const badges: any[] = ov?.thumbnailBottomOverlayViewModel?.badges || [];
      for (const b of badges) {
        const txt = b?.thumbnailBadgeViewModel?.text;
        if (typeof txt === 'string' && /\d+:\d+/.test(txt)) {
          durationSec = parseDurationText(txt);
          break;
        }
      }
      if (durationSec > 0) break;
    }

    const rows: any[] = lm?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const uploader = textOf(rows[0]?.metadataParts?.[0]?.text).trim();

    return {
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title,
      durationSec,
      thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      uploader,
    };
  }

  return null;
}

async function fetchBrowseContinuation(
  apiKey: string,
  clientVersion: string,
  token: string,
): Promise<any[]> {
  const res = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': WEB_UA,
      'Accept-Language': 'en-US,en;q=0.9',
      Cookie: 'SOCS=CAI; CONSENT=YES+1',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion,
          hl: 'en',
          gl: 'US',
        },
      },
      continuation: token,
    }),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as any;
  const actions = data?.onResponseReceivedActions || [];
  const items: any[] = [];
  for (const act of actions) {
    const list =
      act?.appendContinuationItemsAction?.continuationItems ||
      act?.reloadContinuationItemsCommand?.continuationItems;
    if (Array.isArray(list)) items.push(...list);
  }
  return items;
}

function getBundledCaptionDirs(): string[] {
  return [
    path.join(__dirname, 'public', 'captions'),
    path.join(__dirname, 'app', 'src', 'main', 'assets', 'captions'),
  ];
}

function listBundledCaptionIds(): string[] {
  const ids = new Set<string>();
  for (const dir of getBundledCaptionDirs()) {
    try {
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.bn.vtt')) ids.add(f.slice(0, -'.bn.vtt'.length));
      }
    } catch {
      // Directory may not exist
    }
  }
  return Array.from(ids);
}

function readBundledCaption(id: string): string | null {
  if (!/^[\w-]{6,20}$/.test(id)) return null;
  for (const dir of getBundledCaptionDirs()) {
    const full = path.join(dir, `${id}.bn.vtt`);
    if (fs.existsSync(full)) {
      return fs.readFileSync(full, 'utf8');
    }
  }
  return null;
}

async function fetchPlayerViaInnerTube(videoId: string, clientName: 'ANDROID_VR' | 'ANDROID' | 'IOS') {
  const clientConfig =
    clientName === 'ANDROID_VR'
      ? {
          clientName: 'ANDROID_VR',
          clientVersion: '1.62.27',
          deviceMake: 'Oculus',
          deviceModel: 'Quest 3',
          osName: 'Android',
          osVersion: '12L',
          androidSdkVersion: 32,
          hl: 'en',
          gl: 'US',
        }
      : clientName === 'ANDROID'
        ? {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            androidSdkVersion: 30,
            osName: 'Android',
            osVersion: '11',
            hl: 'en',
            gl: 'US',
          }
        : {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceMake: 'Apple',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.2.22D82',
            hl: 'en',
            gl: 'US',
          };

  const ua =
    clientName === 'ANDROID_VR' ? ANDROID_VR_UA : clientName === 'ANDROID' ? ANDROID_UA : IOS_UA;

  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': ua,
      'Accept-Language': 'en-US,en;q=0.9',
    },
    body: JSON.stringify({
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      context: { client: clientConfig },
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as any;
  return { json, ua };
}

function pickBengaliTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  const bn = tracks.filter((t) => typeof t?.languageCode === 'string' && /^bn/i.test(t.languageCode));
  if (bn.length === 0) return null;
  return bn.find((t) => t.kind !== 'asr') || bn[0];
}

function isValidYouTubePlaylistUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(u.hostname)) return null;
    const list = u.searchParams.get('list');
    if (!list || !/^[\w-]{6,100}$/.test(list)) return null;
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(list)}`;
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  // List playlists for a channel
  app.get('/api/playlists', async (req, res) => {
    const chKey = String(req.query.channel || 'short').toLowerCase();
    const channel = CHANNELS[chKey];
    if (!channel) {
      res.status(400).json({ error: 'Invalid channel' });
      return;
    }

    try {
      const response = await fetch(`${channel.url}/playlists`, { headers: ytHeaders() });
      if (!response.ok) {
        throw new Error(`YouTube answered HTTP ${response.status}`);
      }
      const html = await response.text();
      const initialData = extractInitialData(html);
      if (!initialData) {
        throw new Error('Could not parse playlists page from YouTube');
      }
      const apiKey = extractApiKey(html);
      const clientVersion = extractClientVersion(html);

      // Find the playlists grid container
      const gridContainers = walkCollect(
        initialData,
        (o) => Array.isArray(o?.items) && o.items.some((it: any) => it?.gridPlaylistRenderer || it?.lockupViewModel),
      );
      const richGrids = walkCollect(
        initialData,
        (o) =>
          Array.isArray(o?.contents) &&
          o.contents.some(
            (c: any) =>
              c?.richItemRenderer?.content?.lockupViewModel ||
              c?.richItemRenderer?.content?.gridPlaylistRenderer ||
              c?.gridPlaylistRenderer ||
              c?.lockupViewModel,
          ),
      );

      let rawItems: any[] = [];
      if (gridContainers.length > 0) {
        rawItems = gridContainers.flatMap((g: any) => g.items);
      } else if (richGrids.length > 0) {
        rawItems = richGrids.flatMap((g: any) =>
          g.contents.map((c: any) => c?.richItemRenderer?.content || c),
        );
      } else {
        rawItems = walkCollect(initialData, (o) => Boolean(o?.gridPlaylistRenderer || o?.lockupViewModel));
      }

      const map = new Map<string, PlaylistStub>();
      const pushItems = (items: any[]) => {
        for (const it of items) {
          const parsed = parsePlaylistItem(it?.richItemRenderer?.content || it);
          if (parsed && !map.has(parsed.url)) map.set(parsed.url, parsed);
        }
      };

      pushItems(rawItems);
      let nextToken = findContinuationToken(rawItems);
      let page = 0;
      while (apiKey && nextToken && page++ < MAX_PAGES) {
        const more = await fetchBrowseContinuation(apiKey, clientVersion, nextToken);
        if (more.length === 0) break;
        pushItems(more);
        nextToken = findContinuationToken(more);
      }

      res.json({ playlists: Array.from(map.values()) });
    } catch (err) {
      const { message, blocked } = friendlyErrorMessage(err);
      res.status(blocked ? 429 : 502).json({ error: message, blocked });
    }
  });

  // List videos in a playlist
  app.get('/api/playlist', async (req, res) => {
    const safeUrl = isValidYouTubePlaylistUrl(String(req.query.url || ''));
    if (!safeUrl) {
      res.status(400).json({ error: 'Invalid playlist URL' });
      return;
    }

    try {
      const response = await fetch(safeUrl, { headers: ytHeaders() });
      if (!response.ok) {
        throw new Error(`YouTube answered HTTP ${response.status}`);
      }
      const html = await response.text();
      const initialData = extractInitialData(html);
      if (!initialData) {
        throw new Error('Could not parse playlist page from YouTube');
      }
      const apiKey = extractApiKey(html);
      const clientVersion = extractClientVersion(html);

      const lists = walkCollect(
        initialData,
        (o) =>
          Array.isArray(o?.contents) &&
          o.contents.some(
            (c: any) =>
              c?.playlistVideoRenderer ||
              c?.lockupViewModel?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO',
          ),
      );
      let rawItems: any[] =
        lists.length > 0
          ? lists.flatMap((l: any) => l.contents)
          : walkCollect(
              initialData,
              (o) =>
                Boolean(o?.playlistVideoRenderer) ||
                o?.lockupViewModel?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' ||
                Boolean(o?.continuationItemRenderer || o?.continuationItemViewModel),
            );

      const map = new Map<string, VideoStub>();
      const pushVideos = (items: any[]) => {
        for (const it of items) {
          const v = parseVideoItem(it);
          if (v && !map.has(v.id)) map.set(v.id, v);
        }
      };

      pushVideos(rawItems);
      let nextToken = findContinuationToken(rawItems);
      let page = 0;
      while (apiKey && nextToken && page++ < MAX_PAGES) {
        const more = await fetchBrowseContinuation(apiKey, clientVersion, nextToken);
        if (more.length === 0) break;
        pushVideos(more);
        nextToken = findContinuationToken(more);
      }

      res.json({ videos: Array.from(map.values()) });
    } catch (err) {
      const { message, blocked } = friendlyErrorMessage(err);
      res.status(blocked ? 429 : 502).json({ error: message, blocked });
    }
  });

  // Lightweight Bengali caption availability probe (matches CaptionProbe.kt)
  app.get('/api/caption-probe', async (req, res) => {
    const id = String(req.query.id || '');
    if (!/^[\w-]{6,20}$/.test(id)) {
      res.status(400).json({ hasBengali: null });
      return;
    }
    try {
      const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
        headers: ytHeaders(),
      });
      if (!r.ok) {
        res.json({ hasBengali: null });
        return;
      }
      const html = await r.text();
      if (!html.includes('"videoDetails"')) {
        res.json({ hasBengali: null });
        return;
      }
      if (html.includes('"LOGIN_REQUIRED"') || /not a bot/i.test(html)) {
        res.json({ hasBengali: null });
        return;
      }
      const i = html.indexOf('"captionTracks":[');
      if (i < 0) {
        res.json({ hasBengali: false });
        return;
      }
      const endIdx = html.indexOf(']', i);
      const slice = html.slice(i, endIdx > i ? endIdx : Math.min(html.length, i + 6000));
      const hasBengali = /"languageCode":"bn/i.test(slice);
      res.json({ hasBengali });
    } catch {
      res.json({ hasBengali: null });
    }
  });

  // Fetch Bengali captions VTT (YouTube manual/auto first, then bundled)
  app.get('/api/captions', async (req, res) => {
    const id = String(req.query.id || '');
    if (!/^[\w-]{6,20}$/.test(id)) {
      res.status(400).json({ error: 'Invalid video id' });
      return;
    }

    try {
      let tracks: CaptionTrack[] = [];
      let ua = WEB_UA;

      // Try watch page first
      try {
        const pageRes = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
          headers: ytHeaders(),
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          const pr = extractPlayerResponse(html);
          const list = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (Array.isArray(list) && list.length > 0) tracks = list;
        }
      } catch {
        // fallback below
      }

      // InnerTube fallback
      if (tracks.length === 0) {
        for (const client of ['ANDROID_VR', 'IOS', 'ANDROID'] as const) {
          try {
            const out = await fetchPlayerViaInnerTube(id, client);
            const list = out?.json?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
            if (Array.isArray(list) && list.length > 0) {
              tracks = list;
              ua = out!.ua;
              break;
            }
          } catch {
            // continue
          }
        }
      }

      const pick = pickBengaliTrack(tracks);
      if (pick?.baseUrl) {
        const replaceFmt = (fmt: string) =>
          /fmt=[^&]*/.test(pick.baseUrl)
            ? pick.baseUrl.replace(/fmt=[^&]*/, `fmt=${fmt}`)
            : `${pick.baseUrl}${pick.baseUrl.includes('?') ? '&' : '?'}fmt=${fmt}`;

        const candidates = [replaceFmt('vtt'), replaceFmt('srv1'), replaceFmt('json3'), pick.baseUrl];
        for (const subUrl of candidates) {
          const subRes = await fetch(subUrl, {
            headers: {
              'User-Agent': ua,
              'Accept-Language': 'en-US,en;q=0.9',
              Cookie: 'SOCS=CAI; CONSENT=YES+1',
            },
          });
          if (subRes.ok) {
            const body = await subRes.text();
            if (body.trim().length > 0) {
              const lang = pick.languageCode + (pick.kind === 'asr' ? ' (auto)' : '');
              res.json({ vtt: body, lang, hasBengali: true, source: 'youtube' });
              return;
            }
          }
        }
      }

      const bundled = readBundledCaption(id);
      if (bundled) {
        res.json({ vtt: bundled, lang: 'bn (AI)', hasBengali: false, source: 'bundled' });
        return;
      }

      res.json({ vtt: '', lang: null, hasBengali: false, source: 'none' });
    } catch (err) {
      const { message, blocked } = friendlyErrorMessage(err);
      res.status(blocked ? 429 : 502).json({ error: message, blocked });
    }
  });

  // Stream downloadable audio when YouTube permits progressive streams
  app.get('/api/audio', async (req, res) => {
    const id = String(req.query.id || '');
    const compact = String(req.query.compact || '0') === '1';
    if (!/^[\w-]{6,20}$/.test(id)) {
      res.status(400).json({ error: 'Invalid video id' });
      return;
    }

    let lastErr = 'No downloadable audio stream found';
    for (const client of ['ANDROID_VR', 'ANDROID', 'IOS'] as const) {
      try {
        const out = await fetchPlayerViaInnerTube(id, client);
        if (!out) continue;
        const adaptive: any[] = out.json?.streamingData?.adaptiveFormats || [];
        const audioStreams = adaptive.filter(
          (f) => typeof f?.mimeType === 'string' && f.mimeType.startsWith('audio/') && typeof f.url === 'string',
        );
        if (audioStreams.length === 0) {
          const status = out.json?.playabilityStatus?.reason || out.json?.playabilityStatus?.status;
          if (status) lastErr = String(status);
          continue;
        }

        const ordered = compact
          ? [...audioStreams].sort((a, b) => {
              const aOpus = /opus/i.test(a.mimeType) ? 0 : 1;
              const bOpus = /opus/i.test(b.mimeType) ? 0 : 1;
              if (aOpus !== bOpus) return aOpus - bOpus;
              return Math.abs((a.averageBitrate || a.bitrate || 0) / 1000 - 70) -
                Math.abs((b.averageBitrate || b.bitrate || 0) / 1000 - 70);
            })
          : [...audioStreams].sort((a, b) => {
              const aM4a = /mp4/i.test(a.mimeType) ? 0 : 1;
              const bM4a = /mp4/i.test(b.mimeType) ? 0 : 1;
              if (aM4a !== bM4a) return aM4a - bM4a;
              return (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0);
            });

        const chosen = ordered[0];
        const mime = chosen.mimeType.split(';')[0] || 'audio/mp4';
        const ext = /webm|opus/i.test(mime) ? 'webm' : 'm4a';
        const total = Number(chosen.contentLength || 0);

        const upstreamHeaders: Record<string, string> = { 'User-Agent': out.ua };
        if (typeof req.headers.range === 'string') {
          upstreamHeaders.Range = req.headers.range;
        }
        const audioRes = await fetch(chosen.url, { headers: upstreamHeaders });
        if (!audioRes.ok || !audioRes.body) {
          lastErr = `Audio HTTP ${audioRes.status} (${client})`;
          continue;
        }

        res.status(audioRes.status);
        res.setHeader('Content-Type', mime);
        res.setHeader('X-Audio-Ext', ext);
        res.setHeader('Accept-Ranges', 'bytes');
        const cl = audioRes.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);
        else if (total > 0) res.setHeader('Content-Length', String(total));
        const cr = audioRes.headers.get('content-range');
        if (cr) res.setHeader('Content-Range', cr);

        Readable.fromWeb(audioRes.body as any).pipe(res);
        return;
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
      }
    }

    const { message, blocked } = friendlyErrorMessage(lastErr);
    res.status(blocked ? 429 : 502).json({ error: message, blocked });
  });

  // Safe image proxy so canvas color extraction works without CORS taint
  app.get('/api/thumb', async (req, res) => {
    const raw = String(req.query.url || '');
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      res.status(400).end();
      return;
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_THUMB_HOSTS.has(parsed.hostname)) {
      res.status(403).end();
      return;
    }
    try {
      const r = await fetch(parsed.toString(), { headers: { 'User-Agent': WEB_UA } });
      if (!r.ok) {
        res.status(r.status).end();
        return;
      }
      res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const buf = Buffer.from(await r.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // Bundled captions generated via tools/colab
  app.get('/api/bundled-captions', (_req, res) => {
    res.json({ ids: listBundledCaptionIds() });
  });

  app.get('/api/bundled-captions/:id', (req, res) => {
    const vtt = readBundledCaption(req.params.id);
    if (!vtt) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.send(vtt);
  });

  // GitHub releases update check (matches Updater.kt)
  app.get('/api/updates', async (_req, res) => {
    try {
      const r = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': WEB_UA,
        },
      });
      if (r.status === 404) {
        res.json({ release: null });
        return;
      }
      if (!r.ok) {
        throw new Error(`GitHub answered ${r.status}`);
      }
      const data = await r.json();
      res.json({ release: data });
    } catch (err) {
      const { message } = friendlyErrorMessage(err);
      res.status(502).json({ error: message });
    }
  });

  // Vite middleware in dev, static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Vite 6 injects /@vite/client even when hmr/ws are false, which still attempts a
    // WebSocket connection and rejects inside proxied iframe previews. Serve a clean
    // no-WebSocket shim preserving CSS injection and HMR API exports.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
const cspNonce = "document" in globalThis ? document.querySelector("meta[property=csp-nonce]")?.nonce : void 0;
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) style.setAttribute("nonce", cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = void 0; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
    decline: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Golpokothon server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
