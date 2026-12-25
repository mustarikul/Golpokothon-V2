import type { Cue } from './models';

const TIMING = /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})/;
const TAGS = /<[^>]+>/g;

function parseMs(ts: string): number {
  const normalized = ts.replace(',', '.');
  const parts = normalized.split(':');
  const [h, m, sec] = parts.length === 3 ? parts : ['0', parts[0], parts[1]];
  const [s, milli] = sec.split('.');
  return (
    Number(h) * 3_600_000 +
    Number(m) * 60_000 +
    Number(s) * 1000 +
    Number(milli)
  );
}

function cleanLine(s: string): string {
  return s
    .replace(TAGS, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, n) => String.fromCharCode(Number.parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseJson3(text: string): Cue[] {
  try {
    const data = JSON.parse(text) as { events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }> };
    if (!Array.isArray(data?.events)) return [];
    const out: Cue[] = [];
    for (const ev of data.events) {
      if (!Array.isArray(ev.segs)) continue;
      const start = Number(ev.tStartMs ?? 0);
      const dur = Number(ev.dDurationMs ?? 3000);
      const raw = ev.segs.map((s) => s.utf8 ?? '').join('');
      const cleaned = cleanLine(raw);
      if (!cleaned) continue;
      if (out.length > 0 && out[out.length - 1].t === cleaned) {
        out[out.length - 1].e = Math.max(out[out.length - 1].e, start + dur);
      } else {
        out.push({ s: start, e: start + dur, t: cleaned });
      }
    }
    return out.sort((a, b) => a.s - b.s);
  } catch {
    return [];
  }
}

function parseXmlCaptions(text: string): Cue[] {
  const out: Cue[] = [];
  // Handles both <text start="1.23" dur="4.56">...</text> (srv1) and <p t="1230" d="4560">...</p> (srv3)
  const textTag = /<text\s+[^>]*start="([\d.]+)"(?:[^>]*dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/gi;
  let m: RegExpExecArray | null;
  while ((m = textTag.exec(text)) !== null) {
    const s = Math.round(Number(m[1]) * 1000);
    const d = Math.round(Number(m[2] || 3) * 1000);
    const t = cleanLine(m[3]);
    if (!t) continue;
    if (out.length > 0 && out[out.length - 1].t === t) {
      out[out.length - 1].e = Math.max(out[out.length - 1].e, s + d);
    } else {
      out.push({ s, e: s + d, t });
    }
  }
  if (out.length > 0) return out.sort((a, b) => a.s - b.s);

  const pTag = /<p\s+[^>]*t="(\d+)"(?:[^>]*d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = pTag.exec(text)) !== null) {
    const s = Number(m[1]);
    const d = Number(m[2] || 3000);
    const t = cleanLine(m[3]);
    if (!t) continue;
    if (out.length > 0 && out[out.length - 1].t === t) {
      out[out.length - 1].e = Math.max(out[out.length - 1].e, s + d);
    } else {
      out.push({ s, e: s + d, t });
    }
  }
  return out.sort((a, b) => a.s - b.s);
}

/** WebVTT / SRT / YouTube XML / YouTube JSON3 -> Cue list. Tidies rolling auto-caption duplicates. */
export function parseVtt(text: string): Cue[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{')) {
    const jsonCues = parseJson3(trimmed);
    if (jsonCues.length > 0) return jsonCues;
  }
  if (trimmed.startsWith('<') || trimmed.includes('<transcript') || trimmed.includes('<timedtext')) {
    const xmlCues = parseXmlCaptions(trimmed);
    if (xmlCues.length > 0) return xmlCues;
  }

  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: Cue[] = [];
  let prevLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const m = TIMING.exec(lines[i]);
    if (!m) {
      i++;
      continue;
    }
    const start = parseMs(m[1]);
    const end = parseMs(m[2]);
    i++;
    const body: string[] = [];
    while (i < lines.length && lines[i].trim() !== '') {
      const cleaned = cleanLine(lines[i]);
      if (cleaned.length > 0) body.push(cleaned);
      i++;
    }
    if (body.length === 0) continue;

    // Rolling captions repeat the previous cue's last line as the first line.
    const fresh =
      prevLines.length > 0 && body[0] === prevLines[prevLines.length - 1]
        ? body.slice(1)
        : body;
    prevLines = body;

    if (fresh.length === 0) {
      if (out.length > 0) out[out.length - 1].e = Math.max(out[out.length - 1].e, end);
      continue;
    }
    const t = fresh.join(' ');
    if (out.length > 0 && out[out.length - 1].t === t) {
      out[out.length - 1].e = Math.max(out[out.length - 1].e, end);
    } else {
      out.push({ s: start, e: end, t });
    }
  }

  return out.sort((a, b) => a.s - b.s);
}

/** Index of the last cue that has started, or -1. */
export function activeCueIndex(cues: Cue[], posMs: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid].s <= posMs) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
