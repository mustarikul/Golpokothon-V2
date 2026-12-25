import React, { useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  ListMusic,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Subtitles,
} from 'lucide-react';
import type { Cue } from '../data/models';
import { displayTitle, storyByline } from '../data/stories';
import { fmtTime } from '../data/api';
import { haptics } from '../utils/haptics';
import type { QueueTrack } from '../player/useAudioEngine';
import {
  ContainedLoadingIndicator,
  MorphArtworkFrame,
  WavyLinearProgress,
} from './ExpressiveShapes';
import { Transcript } from './Transcript';
import { Thumb } from './Thumb';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

interface ExpressivePlayerProps {
  track: QueueTrack;
  queue: QueueTrack[];
  localThumbUrl?: string | null;
  thumbUrls: Record<string, string>;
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
  onJumpQueue: (id: string) => void;
}

export const ExpressivePlayer: React.FC<ExpressivePlayerProps> = ({
  track,
  queue,
  localThumbUrl,
  thumbUrls,
  playing,
  buffering,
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
  onJumpQueue,
}) => {
  const [dragging, setDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);
  const [panelTab, setPanelTab] = useState<'transcript' | 'queue'>('transcript');
  const [mobileView, setMobileView] = useState<'stage' | 'transcript' | 'queue'>('stage');

  const max = Math.max(1, durationMs);
  const shown = dragging ? dragValue : Math.min(positionMs, max);
  const frac = Math.max(0, Math.min(1, shown / max));
  const ytUrl = `https://www.youtube.com/watch?v=${track.id}&t=${Math.floor(positionMs / 1000)}s`;

  const renderQueuePanel = () => (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 space-y-2.5 max-w-2xl mx-auto w-full">
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="type-title-expressive text-lg">Up next</h2>
        <span className="text-xs tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
          {queue.length} {queue.length === 1 ? 'episode' : 'episodes'}
        </span>
      </div>
      {queue.map((item, idx) => {
        const current = item.id === track.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              haptics.tap();
              onJumpQueue(item.id);
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-[22px] text-left cursor-pointer m3-spring hover:scale-[1.01]"
            style={{
              backgroundColor: current
                ? 'var(--md-primary-container)'
                : 'var(--md-surface-container-low)',
              color: current
                ? 'var(--md-on-primary-container)'
                : 'var(--md-on-surface)',
            }}
          >
            <span className="w-6 text-center text-xs font-semibold tabular-nums opacity-70 shrink-0">
              {idx + 1}
            </span>
            <Thumb
              src={item.thumb}
              localObjectUrl={thumbUrls[item.id]}
              className="w-16 aspect-video shrink-0"
              roundedClass="rounded-xl"
            />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold line-clamp-2 leading-snug">
                {displayTitle(item.title)}
              </div>
              <div className="text-xs opacity-70 tabular-nums mt-0.5">
                {fmtTime(item.durationSec * 1000)}
                {item.isLocal ? ' · Offline' : ''}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  const renderTranscriptPanel = () => {
    if (loadingCues) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3">
          <ContainedLoadingIndicator size={64} label="Loading captions" />
          <p className="text-sm" style={{ color: 'var(--md-on-surface-variant)' }}>
            Loading synced Bengali transcript…
          </p>
        </div>
      );
    }
    if (cues.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center text-center px-8 gap-3">
          <Subtitles
            className="w-10 h-10 opacity-40"
            style={{ color: 'var(--md-on-surface-variant)' }}
          />
          <p className="text-base font-medium">No captions available</p>
          <p
            className="text-sm max-w-xs leading-relaxed"
            style={{ color: 'var(--md-on-surface-variant)' }}
          >
            YouTube did not provide a Bengali transcript for this episode yet.
          </p>
        </div>
      );
    }
    return <Transcript cues={cues} positionMs={positionMs} onSeek={onSeek} />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col m3-sheet-enter"
      style={{
        backgroundColor: 'var(--md-surface)',
        color: 'var(--md-on-surface)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
    >
      {/* Ambient subtle top tonal gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 80% 70% at 30% 0%, var(--md-primary-container), transparent 72%)',
        }}
      />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-6 h-16 shrink-0">
        <button
          type="button"
          onClick={() => {
            haptics.tick();
            onClose();
          }}
          aria-label="Close player"
          className="w-11 h-11 flex items-center justify-center cursor-pointer m3-morph-btn"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Mobile view switch */}
        <div
          className="lg:hidden inline-flex items-center gap-0.5 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-high)' }}
        >
          {(
            [
              { id: 'stage', label: 'Player' },
              { id: 'transcript', label: 'Text' },
              { id: 'queue', label: 'Queue' },
            ] as const
          ).map((t) => {
            const active = mobileView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setMobileView(t.id);
                }}
                className="h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--md-primary)' : 'transparent',
                  color: active
                    ? 'var(--md-on-primary)'
                    : 'var(--md-on-surface-variant)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Desktop right-panel tab switch */}
        <div
          className="hidden lg:inline-flex items-center gap-1 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-high)' }}
        >
          <button
            type="button"
            data-active={panelTab === 'transcript'}
            onClick={() => {
              haptics.tick();
              setPanelTab('transcript');
            }}
            className="m3-connected-item inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: panelTab === 'transcript' ? 'var(--md-primary)' : 'transparent',
              color:
                panelTab === 'transcript'
                  ? 'var(--md-on-primary)'
                  : 'var(--md-on-surface-variant)',
            }}
          >
            <Subtitles className="w-3.5 h-3.5" />
            <span>Transcript</span>
          </button>
          <button
            type="button"
            data-active={panelTab === 'queue'}
            onClick={() => {
              haptics.tick();
              setPanelTab('queue');
            }}
            className="m3-connected-item inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: panelTab === 'queue' ? 'var(--md-primary)' : 'transparent',
              color:
                panelTab === 'queue'
                  ? 'var(--md-on-primary)'
                  : 'var(--md-on-surface-variant)',
            }}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Queue ({queue.length})</span>
          </button>
        </div>

        <a
          href={ytUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (playing) onToggle();
          }}
          aria-label="Open in YouTube"
          title="Open in YouTube"
          className="w-11 h-11 flex items-center justify-center m3-morph-btn"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
        >
          <ExternalLink className="w-4 h-4" />
        </a>
      </header>

      {/* Main Split Stage */}
      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(360px,460px)_1fr]">
        {/* Left Stage: Artwork + Metadata + Wavy Seek + Transport */}
        <div
          className={`flex flex-col items-center justify-between px-6 sm:px-10 py-4 lg:py-6 overflow-y-auto ${
            mobileView !== 'stage' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Morphing Expressive Artwork */}
          <div className="w-full flex-1 flex items-center justify-center py-2">
            <div className="w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72 relative">
              <MorphArtworkFrame
                variant={playing ? 'cookie' : 'squircle'}
                animate={playing}
                className="w-full h-full drop-shadow-xl"
              >
                <Thumb
                  src={track.thumb}
                  localObjectUrl={localThumbUrl}
                  className="w-full h-full"
                  roundedClass="rounded-none"
                />
              </MorphArtworkFrame>
              {buffering && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <ContainedLoadingIndicator size={72} label="Buffering" />
                </div>
              )}
            </div>
          </div>

          {/* Title + Controls */}
          <div className="w-full max-w-md space-y-5 pt-2">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenLocation();
              }}
              className="w-full text-center cursor-pointer rounded-2xl py-1 hover:opacity-80 transition-opacity"
            >
              <h1 className="type-display-lg text-2xl sm:text-[1.75rem] leading-tight line-clamp-2">
                {displayTitle(track.title)}
              </h1>
              <p
                className="text-sm mt-1 truncate"
                style={{ color: 'var(--md-on-surface-variant)' }}
              >
                {storyByline(track.title, track.playlist, track.channel)}
                {mode === 'local' ? ' · Offline' : mode === 'youtube' ? ' · Streaming' : ''}
              </p>
            </button>

            {error && (
              <p className="text-xs text-center" style={{ color: 'var(--md-error)' }}>
                {error}
              </p>
            )}

            {/* Animated Wavy Seek Slider */}
            <div className="space-y-1">
              <div className="relative h-9 flex items-center">
                <WavyLinearProgress
                  fraction={frac}
                  active={playing && !dragging}
                  height={12}
                />
                {/* Crisp M3 Expressive vertical pill thumb */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 rounded-full transition-transform duration-150"
                  style={{
                    left: `${frac * 100}%`,
                    height: dragging ? 30 : 24,
                    backgroundColor: 'var(--md-primary)',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.22)',
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={max}
                  value={shown}
                  aria-label="Seek position"
                  className="m3-seek-overlay absolute inset-0 w-full h-full"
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
              </div>

              <div
                className="flex items-center justify-between text-xs font-medium tabular-nums px-0.5"
                style={{ color: 'var(--md-on-surface-variant)' }}
              >
                <span>{fmtTime(shown)}</span>
                <span>-{fmtTime(Math.max(0, durationMs - shown))}</span>
              </div>
            </div>

            {/* Expressive Spring-Morphing Transport Group */}
            <div className="flex items-center justify-center gap-2 sm:gap-2.5">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => {
                  haptics.tap();
                  onPrev();
                }}
                aria-label="Previous episode"
                className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer disabled:opacity-30"
                style={{
                  backgroundColor: 'var(--md-surface-container-high)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSkip(-10_000);
                }}
                aria-label="Back 10 seconds"
                className="w-14 h-14 sm:w-16 sm:h-16 flex flex-col items-center justify-center m3-transport-btn cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-secondary-container)',
                  color: 'var(--md-on-secondary-container)',
                }}
              >
                <RotateCcw className="w-5 h-5" />
                <span className="text-[10px] font-bold leading-none mt-0.5">10</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.toggle(!playing);
                  onToggle();
                }}
                aria-label={playing ? 'Pause' : 'Play'}
                className="h-16 sm:h-[74px] flex items-center justify-center m3-transport-btn cursor-pointer shadow-sm"
                style={{
                  width: playing ? 96 : 124,
                  borderRadius: playing ? 26 : 9999,
                  backgroundColor: 'var(--md-primary)',
                  color: 'var(--md-on-primary)',
                }}
              >
                {playing ? (
                  <Pause className="w-8 h-8 fill-current" />
                ) : (
                  <Play className="w-8 h-8 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSkip(30_000);
                }}
                aria-label="Forward 30 seconds"
                className="w-14 h-14 sm:w-16 sm:h-16 flex flex-col items-center justify-center m3-transport-btn cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-secondary-container)',
                  color: 'var(--md-on-secondary-container)',
                }}
              >
                <RotateCw className="w-5 h-5" />
                <span className="text-[10px] font-bold leading-none mt-0.5">30</span>
              </button>

              <button
                type="button"
                disabled={!hasNext}
                onClick={() => {
                  haptics.tap();
                  onNext();
                }}
                aria-label="Next episode"
                className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer disabled:opacity-30"
                style={{
                  backgroundColor: 'var(--md-surface-container-high)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            </div>

            {/* Connected Playback Speed Selector */}
            <div className="flex justify-center pt-1">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-full"
                style={{ backgroundColor: 'var(--md-surface-container-low)' }}
                role="group"
                aria-label="Playback speed"
              >
                {SPEEDS.map((s) => {
                  const active = Math.abs(speed - s) < 0.01;
                  return (
                    <button
                      key={s}
                      type="button"
                      data-active={active}
                      onClick={() => {
                        haptics.tick();
                        onSpeed(s);
                      }}
                      className="m3-connected-item h-8 px-3 text-xs font-semibold tabular-nums cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'var(--md-primary-container)'
                          : 'transparent',
                        color: active
                          ? 'var(--md-on-primary-container)'
                          : 'var(--md-on-surface-variant)',
                      }}
                    >
                      {s}x
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Stage: Synced Transcript or Queue (desktop always visible, mobile via segmented toggle) */}
        <div
          className={`min-h-0 flex-col lg:border-l ${
            mobileView === 'stage' ? 'hidden lg:flex' : 'flex'
          }`}
          style={{
            borderColor: 'color-mix(in srgb, var(--md-outline-variant) 45%, transparent)',
            backgroundColor: 'var(--md-surface-container-lowest)',
          }}
        >
          {/* On desktop show chosen panelTab; on mobile show mobileView */}
          <div className="flex-1 min-h-0 hidden lg:flex flex-col">
            {panelTab === 'transcript' ? renderTranscriptPanel() : renderQueuePanel()}
          </div>
          <div className="flex-1 min-h-0 flex lg:hidden flex-col">
            {mobileView === 'transcript' ? renderTranscriptPanel() : renderQueuePanel()}
          </div>
        </div>
      </div>
    </div>
  );
};
