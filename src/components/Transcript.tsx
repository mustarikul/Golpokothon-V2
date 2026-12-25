import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import type { Cue } from '../data/models';
import { activeCueIndex } from '../data/vtt';

/**
 * Apple Podcasts-style synced Bengali transcript:
 * current line bright and full size; inactive lines use an OPAQUE color-mix blend
 * of surface and onSurface (never CSS opacity) so overlapping Bengali conjunct parts
 * never double-draw brighter.
 */
export const Transcript: React.FC<{
  cues: Cue[];
  positionMs: number;
  onSeek: (ms: number) => void;
}> = React.memo(({ cues, positionMs, onSeek }) => {
  const active = useMemo(() => activeCueIndex(cues, positionMs), [cues, positionMs]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [follow, setFollow] = useState(true);
  const isProgrammaticScroll = useRef(false);

  // Scroll the active line smoothly to ~33% from the top of the viewport.
  useEffect(() => {
    if (!follow || active < 0) return;
    const container = containerRef.current;
    const el = itemRefs.current[active];
    if (!container || !el) return;

    const anchor = container.clientHeight * 0.33;
    const targetTop = el.offsetTop - anchor;
    isProgrammaticScroll.current = true;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    const t = window.setTimeout(() => {
      isProgrammaticScroll.current = false;
    }, 650);
    return () => window.clearTimeout(t);
  }, [active, follow]);

  // User manual scroll pauses auto-follow.
  const handleUserScroll = () => {
    if (!isProgrammaticScroll.current && follow) {
      setFollow(false);
    }
  };

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden">
      <div
        ref={containerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        onPointerDown={(e) => {
          // Only treat scrollbar dragging as manual scroll
          const container = containerRef.current;
          if (container && e.clientX > container.getBoundingClientRect().right - 16) {
            handleUserScroll();
          }
        }}
        className="h-full overflow-y-auto px-6 sm:px-10 md:px-16 lg:px-24 py-28 sm:py-32 max-w-4xl mx-auto"
      >
        <div className="flex flex-col gap-1">
          {cues.map((cue, i) => {
            const isActive = i === active;
            return (
              <button
                key={`${i}-${cue.s}`}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                onClick={() => {
                  setFollow(true);
                  onSeek(cue.s);
                }}
                className="w-full text-left py-2.5 cursor-pointer bg-transparent border-0 focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
                style={{
                  color: isActive
                    ? 'var(--md-on-surface)'
                    : 'color-mix(in srgb, var(--md-on-surface) 42%, var(--md-surface))',
                  transform: isActive ? 'scale(1)' : 'scale(0.93)',
                  transformOrigin: 'left center',
                  transition:
                    'color 450ms cubic-bezier(0.4, 0, 0.2, 1), transform 450ms cubic-bezier(0.4, 0, 0.2, 1)',
                  fontSize: 'clamp(1.375rem, 2.6vw, 1.75rem)',
                  lineHeight: 1.55,
                  fontWeight: 700,
                }}
              >
                {cue.t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top and bottom surface gradient fade scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-14"
        style={{
          background: 'linear-gradient(to bottom, var(--md-surface), transparent)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 h-14"
        style={{
          background: 'linear-gradient(to top, var(--md-surface), transparent)',
        }}
      />

      {!follow && (
        <button
          type="button"
          onClick={() => setFollow(true)}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-medium shadow-lg cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
          style={{
            backgroundColor: 'var(--md-primary-container)',
            color: 'var(--md-on-primary-container)',
          }}
        >
          <LocateFixed className="w-4 h-4" />
          <span>Jump to current line</span>
        </button>
      )}
    </div>
  );
});
