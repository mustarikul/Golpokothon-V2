"""Word timings -> readable caption cues -> WebVTT. Pure Python so it can be tested without a GPU."""
import re

END = ("।", "?", "!", ".", "…", "॥")


def ts(sec: float) -> str:
    ms = int(round(sec * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def build_cues(words, max_chars=80, max_dur=7.0, gap=0.9):
    """words: list of (start, end, text). Breaks at sentence ends, long pauses, or when a line gets long."""
    cues, cur = [], []

    def flush():
        nonlocal cur
        if cur:
            text = "".join(w for _, _, w in cur).strip()
            if text:
                cues.append([cur[0][0], cur[-1][1], text])
        cur = []

    for s, e, w in words:
        if cur:
            so_far = "".join(x for _, _, x in cur)
            if (s - cur[-1][1] > gap) or (len(so_far) + len(w) > max_chars) or (e - cur[0][0] > max_dur):
                flush()
        cur.append((s, e, w))
        if w.strip().endswith(END):
            flush()
    flush()
    return cues


_REPEAT = re.compile(r"(.{4,}?)(?:\s*\1){2,}")      # "abc abc abc abc" -> "abc"
_JUNK = re.compile(r"^[\s\W_♪♫\[\]\(\)]*$")        # only punctuation / music notes


def clean_cues(cues):
    """Drop Whisper's usual silence/music hallucinations: loops, junk, immediate duplicates."""
    out = []
    for s, e, t in cues:
        t = _REPEAT.sub(r"\1", t).strip()
        if not t or _JUNK.match(t):
            continue
        if e - s > 12 and len(t) <= 3:      # a long stretch "explained" by a couple of characters
            continue
        if out and out[-1][2] == t:
            out[-1][1] = max(out[-1][1], e)
            continue
        out.append([s, e, t])
    # no overlaps: each cue ends no later than the next one starts
    for a, b in zip(out, out[1:]):
        if a[1] > b[0]:
            a[1] = b[0]
    return out


def to_vtt(cues) -> str:
    lines = ["WEBVTT", ""]
    for s, e, t in cues:
        lines += [f"{ts(s)} --> {ts(e)}", t, ""]
    return "\n".join(lines)
