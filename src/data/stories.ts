import type { VideoStub } from './models';

export interface SingleStory {
  kind: 'single';
  key: string;
  video: VideoStub;
  title: string;
  partTag: string | null;
}

export interface StoryPart {
  video: VideoStub;
  index: number;
  total: number | null;
  label: string;
}

export interface SeriesStory {
  kind: 'series';
  key: string;
  title: string;
  parts: StoryPart[];
}

export type StoryItem = SingleStory | SeriesStory;

const FRACTION = /(?<![0-9])([0-9]{1,3})\s*[/\u2215\u2044]\s*([0-9]{1,3})(?![0-9])/g;
const PART_WORD =
  /(?:\b(?:part|episode|ep|chapter)\b\.?\s*[-:\u2013]?\s*([0-9]{1,3})(?![0-9]))|(?:(?:পর্ব|ভাগ|খণ্ড|খন্ড|অধ্যায়)\s*[-:\u2013]?\s*([0-9]{1,3})(?![0-9]))/gi;
const EMPTY_BRACKETS = /[([{\uFF08\u3010]\s*[)\]}\uFF09\u3011]/g;
const EDGE_JUNK = /^[\s\-\u2013\u2014:\uFF1A,.;\u00B7\u2022]+|[\s\-\u2013\u2014:\uFF1A,.;\u00B7\u2022]+$/g;
const SPLIT = /\s*\|\s*|\s+[-\u2013\u2014]\s+/;
const NOT_KEY = /[^\p{L}\p{M}\p{N}]/gu;
const CHANNEL_MARK = /golpokothon|golpo\s*kothon|kollol|kallol/i;

const collator = new Intl.Collator('bn-BD', { sensitivity: 'accent' });

interface ParsedTitle {
  display: string;
  key: string;
  index: number | null;
  total: number | null;
  segments: string[];
}

export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}

export function sortedByName<T>(list: T[], getName: (item: T) => string): T[] {
  return [...list].sort((x, y) => compareNames(getName(x), getName(y)));
}

export function bnDigits(n: number): string {
  return String(n).replace(/[0-9]/g, (ch) =>
    String.fromCharCode(0x09e6 + ch.charCodeAt(0) - 48),
  );
}

export function partLabel(index: number, total: number | null): string {
  return total != null ? `পর্ব ${bnDigits(index)}/${bnDigits(total)}` : `পর্ব ${bnDigits(index)}`;
}

function normDigits(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x09e6 && code <= 0x09ef) {
      out += String.fromCharCode(48 + (code - 0x09e6));
    } else {
      out += s[i];
    }
  }
  return out;
}

function cleanEdge(s: string): string {
  return s.trim().replace(EDGE_JUNK, '').trim();
}

function parseTitle(raw: string): ParsedTitle {
  let s = raw;
  let index: number | null = null;
  let total: number | null = null;

  // Match digits on an ASCII copy of the same length, then remove from the original text,
  // so Bengali digits belonging to the title ("১৯৭১") are preserved verbatim.
  const normalizedForFraction = normDigits(s);
  FRACTION.lastIndex = 0;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = FRACTION.exec(normalizedForFraction)) !== null) {
    const a = Number.parseInt(fMatch[1], 10);
    const b = Number.parseInt(fMatch[2], 10);
    if (b >= 2 && a >= 1 && a <= b) {
      index = a;
      total = b;
      s = s.slice(0, fMatch.index) + s.slice(fMatch.index + fMatch[0].length);
      break;
    }
  }

  const normalizedForParts = normDigits(s);
  if (index === null) {
    PART_WORD.lastIndex = 0;
    const pm = PART_WORD.exec(normalizedForParts);
    if (pm) {
      const digits = pm[1] || pm[2];
      const parsed = Number.parseInt(digits, 10);
      if (!Number.isNaN(parsed)) index = parsed;
    }
  }

  const partMatches: Array<{ start: number; end: number }> = [];
  PART_WORD.lastIndex = 0;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = PART_WORD.exec(normalizedForParts)) !== null) {
    partMatches.push({ start: pMatch.index, end: pMatch.index + pMatch[0].length });
  }
  for (let i = partMatches.length - 1; i >= 0; i--) {
    s = s.slice(0, partMatches[i].start) + ' ' + s.slice(partMatches[i].end);
  }
  s = s.replace(EMPTY_BRACKETS, ' ');

  const segments = s.split(SPLIT).map(cleanEdge).filter((seg) => seg.length > 0);
  const display = segments[0] || cleanEdge(raw) || raw;
  const key = display.toLowerCase().replace(NOT_KEY, '');
  return { display, key, index, total, segments };
}

/**
 * Writer line from a title ("<story> N/M | <writer bn> | <writer en> | Golpokothon by Kollol"):
 * joins the Bengali and English writer segments as "বাংলা - English".
 */
export function writerFromTitle(raw: string): string | null {
  const segs = parseTitle(raw).segments;
  if (segs.length < 2) return null;
  let end = -1;
  for (let i = segs.length - 1; i >= 0; i--) {
    if (CHANNEL_MARK.test(segs[i])) {
      end = i;
      break;
    }
  }
  const limit = end < 0 ? segs.length : end;
  const mid = segs.slice(1, limit).filter((seg) => seg.length >= 2 && seg.length <= 60);
  const bn = mid[0];
  if (!bn) return null;
  const en = mid.slice(1).find((seg) => /[A-Za-z]/.test(seg));
  return en ? `${bn} - ${en}` : bn;
}

export function storyByline(title: string, playlist: string | null | undefined, channel: string): string {
  return writerFromTitle(title) || playlist || channel;
}

export function displayTitle(raw: string): string {
  const p = parseTitle(raw);
  if (p.index === null) return p.display;
  if (p.total != null) return `${p.display} (${bnDigits(p.index)}/${bnDigits(p.total)})`;
  return `${p.display} (${bnDigits(p.index)})`;
}

export function groupStories(videos: VideoStub[]): StoryItem[] {
  const parsed = videos.map((video) => ({ video, p: parseTitle(video.title) }));

  const byKey = new Map<string, Array<{ video: VideoStub; p: ParsedTitle }>>();
  for (const entry of parsed) {
    if (entry.p.index !== null && entry.p.key.length > 0) {
      const list = byKey.get(entry.p.key) || [];
      list.push(entry);
      byKey.set(entry.p.key, list);
    }
  }

  const out: StoryItem[] = [];
  const emitted = new Set<string>();
  for (const entry of parsed) {
    const { video, p } = entry;
    const members = p.index !== null && p.key.length > 0 ? byKey.get(p.key) : undefined;
    if (members && members.length >= 2) {
      if (emitted.has(p.key)) continue;
      emitted.add(p.key);
      const totals = members.map((m) => m.p.total).filter((t): t is number => t != null);
      const maxTotal = totals.length > 0 ? Math.max(...totals) : null;
      const parts: StoryPart[] = [...members]
        .sort((a, b) => (a.p.index ?? 0) - (b.p.index ?? 0))
        .map((m) => {
          const idx = m.p.index!;
          const tot = m.p.total ?? maxTotal;
          return {
            video: m.video,
            index: idx,
            total: tot,
            label: partLabel(idx, tot),
          };
        });
      out.push({
        kind: 'series',
        key: `s:${p.key}`,
        title: members[0].p.display,
        parts,
      });
    } else {
      out.push({
        kind: 'single',
        key: `v:${video.id}`,
        video,
        title: p.display,
        partTag: p.index !== null ? partLabel(p.index, p.total) : null,
      });
    }
  }
  return sortedByName(out, (item) => item.title);
}
