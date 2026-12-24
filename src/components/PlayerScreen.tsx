import React, { useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { Cue } from '../data/models';
import { displayTitle, storyByline } from '../data/stories';
import { fmtTime } from '../data/api';
import { Transcript } from './Transcript';
import { Thumb } from './Thumb';

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

interface PlayerScreenProps {
  id: string;
  title: string;
  playlist: string | null;
  channel: string;
  thumb: string | null;
  localThumbUrl?: string | null;
  playing: boolean;
  buffering: boolean;
  positionMs: number;
  durationMs: number;
  speed: number;
  hasPrev: boolean;
  hasNext: boolean;
  cues: Cue[];
  loadingCues: boolean;
  error: string | null;
  mode: 'local' | 'youtube' | 'idle';
  onClose: () => void;
  onOpenLocation: () => void;
  onToggle: () => void;
  onSeek: (ms: number) => void;
  onSkip: (deltaMs: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSpeed: (speed: number) => void;
}

export const PlayerScreen: React.FC<PlayerScreenProps> = ({
  id,
  title,
  playlist,
  channel,
  thumb,
  localThumbUrl,
  playing,
  positionMs,
  durationMs,
  speed,
  hasPrev,
  hasNext,
  cues,
  loadingCues,
  error,
  mode,
  onClose,
  onOpenLocation,
  onToggle,
  onSeek,
  onSkip,
  onPrev,
  onNext,
  onSpeed,
}) => {
  const [dragging, setDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);

  const max = Math.max(1, durationMs);
  const shown = dragging ? dragValue : Math.min(positionMs, max);
  const sliderPct = Math.max(0, Math.min(100, (shown / max) * 100));
  const queued = hasPrev || hasNext;

  const ytUrl = `https://www.youtube.com/watch?v=${id}&t=${Math.floor(positionMs / 1000)}s`;

  const cycleSpeed = () => {
    const idx = SPEEDS.findIndex((s) => s >= speed - 0.01);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    onSpeed(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col player-enter"
      style={{
        backgroundColor: 'var(--md-surface)',
        color: 'var(--md-on-surface)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Audio Player"
    >
      {/* Header */}
      <header className="flex items-center gap-1 px-2 sm:px-4 py-2 shrink-0 max-w-5xl w-full mx-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close player"
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          <ChevronDown className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={onOpenLocation}
          className="flex-1 min-w-0 flex items-center gap-3 p-1.5 rounded-2xl text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          <Thumb
            src={thumb}
            localObjectUrl={localThumbUrl}
            className="w-20 aspect-video"
            roundedClass="rounded-xl"
          />
          <div className="flex-1 min-w-0">
            <div className="font-chunky text-sm sm:text-base line-clamp-2 leading-tight">
              {displayTitle(title)}
            </div>
            <div
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {storyByline(title, playlist, channel)}
            </div>
          </div>
        </button>

        <a
          href={ytUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (playing) onToggle();
          }}
          aria-label="Open in YouTube"
          title="Open in YouTube"
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          style={{ color: 'var(--md-on-surface)' }}
        >
          <ExternalLink className="w-5 h-5" />
        </a>
      </header>

      {/* Center: Synced Transcript or Artwork fallback */}
      <div className="flex-1 min-h-0 relative flex flex-col">
        {cues.length > 0 ? (
          <Transcript cues={cues} positionMs={positionMs} onSeek={onSeek} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
            <Thumb
              src={thumb}
              localObjectUrl={localThumbUrl}
              className="w-full max-w-md aspect-video shadow-md"
              roundedClass="rounded-[2rem]"
            />
            <p className="mt-5 text-sm" style={{ color: 'var(--md-on-surface-variant)' }}>
              {loadingCues ? 'Loading captions…' : 'No captions for this episode'}
            </p>
            {mode === 'youtube' && !error && (
              <p className="mt-1.5 text-xs opacity-75" style={{ color: 'var(--md-on-surface-variant)' }}>
                Streaming from YouTube
              </p>
            )}
            {error && (
              <p className="mt-2 text-xs max-w-sm" style={{ color: 'var(--md-error)' }}>
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="px-6 sm:px-10 pb-5 pt-2 shrink-0 max-w-2xl w-full mx-auto">
        <input
          type="range"
          min={0}
          max={max}
          value={shown}
          aria-label="Seek position"
          className="m3-slider"
          style={{ '--slider-pct': `${sliderPct}%` } as React.CSSProperties}
          onChange={(e) => {
            setDragging(true);
            setDragValue(Number(e.target.value));
          }}
          onMouseUp={() => {
            if (dragging) {
              onSeek(dragValue);
              setDragging(false);
            }
          }}
          onTouchEnd={() => {
            if (dragging) {
              onSeek(dragValue);
              setDragging(false);
            }
          }}
          onKeyUp={() => {
            if (dragging) {
              onSeek(dragValue);
              setDragging(false);
            }
          }}
        />
        <div
          className="flex items-center justify-between text-xs font-medium tabular-nums px-0.5 -mt-0.5"
          style={{ color: 'var(--md-on-surface-variant)' }}
        >
          <span>{fmtTime(shown)}</span>
          <span>-{fmtTime(Math.max(0, durationMs - shown))}</span>
        </div>

        {/* Expressive transport buttons: Replay 10s, morphing Play/Pause, Forward 30s */}
        <div className="flex items-center justify-center gap-2.5 mt-4">
          <button
            type="button"
            onClick={() => onSkip(-10_000)}
            aria-label="Back 10 seconds"
            title="Back 10s"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-95 active:rounded-full"
            style={{
              backgroundColor: 'var(--md-secondary-container)',
              color: 'var(--md-on-secondary-container)',
            }}
          >
            <RotateCcw className="w-7 h-7" />
            <span className="text-[10px] font-bold leading-none mt-0.5">10</span>
          </button>

          <button
            type="button"
            onClick={onToggle}
            aria-label={playing ? 'Pause' : 'Play'}
            className="h-16 sm:h-20 rounded-3xl flex items-center justify-center cursor-pointer transition-all duration-300 active:scale-95 active:rounded-full"
            style={{
              width: playing ? '96px' : '144px',
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
              transitionTimingFunction: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
            }}
          >
            {playing ? (
              <Pause className="w-9 h-9 fill-current" />
            ) : (
              <Play className="w-9 h-9 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSkip(30_000)}
            aria-label="Forward 30 seconds"
            title="Forward 30s"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-95 active:rounded-full"
            style={{
              backgroundColor: 'var(--md-secondary-container)',
              color: 'var(--md-on-secondary-container)',
            }}
          >
            <RotateCw className="w-7 h-7" />
            <span className="text-[10px] font-bold leading-none mt-0.5">30</span>
          </button>
        </div>

        {/* Queue prev/next + speed cycler */}
        <div className="flex items-center justify-center gap-2 mt-3">
          {queued && (
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              aria-label="Previous episode"
              className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35 transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={cycleSpeed}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap cursor-pointer transition-transform active:scale-95 tabular-nums"
            style={{
              backgroundColor: speed === 1 ? 'var(--md-surface-dim)' : 'var(--md-primary)',
              color: speed === 1 ? 'var(--md-on-surface)' : 'var(--md-on-primary)',
            }}
          >
            <Gauge className="w-4 h-4" />
            <span>{speed === 1 ? 'Playback speed' : `${speed.toFixed(2)}x`}</span>
          </button>

          {queued && (
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              aria-label="Next episode"
              className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35 transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
