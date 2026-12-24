import type { Cue } from './models';

const TIMING = /((?:\d+:)?\d{2}:\d{2}\.\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}\.\d{3})/;
const TAGS = /<[^>]+>/g;

function parseMs(ts: string): number {
  const parts = ts.split(':');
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
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/** WebVTT -> Cue list. Also tidies YouTube auto-caption "rolling" duplicates. */
export function parseVtt(text: string): Cue[] {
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
