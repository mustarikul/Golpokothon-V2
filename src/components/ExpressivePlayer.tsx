import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  ListMusic,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Subtitles,
  X,
} from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import type { Cue } from '../data/models';
import { displayTitle, storyByline } from '../data/stories';
import { fmtTime } from '../data/api';
import { haptics } from '../utils/haptics';
import type { QueueTrack } from '../player/useAudioEngine';
import type { SleepTimerMode } from '../hooks/useSleepTimer';
import {
  ContainedLoadingIndicator,
  MorphArtworkFrame,
  WavyLinearProgress,
} from './ExpressiveShapes';
import { Transcript } from './Transcript';
import { Thumb } from './Thumb';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SLEEP_PRESETS = [5, 15, 30, 45, 60];

export interface SleepTimerControl {
  mode: SleepTimerMode;
  remainingSec: number;
  fadeOut: boolean;
  active: boolean;
  badgeLabel: string | null;
  startMinutes: (minutes: number) => void;
  extendMinutes: (minutes: number) => void;
  setEndMode: (mode: 'endOfEpisode' | 'endOfQueue') => void;
  setFadeOut: (on: boolean) => void;
  cancel: () => void;
}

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
  sleepTimer: SleepTimerControl;
  onClose: () => void;
  onOpenLocation: () => void;
  onToggle: () => void;
  onSeek: (ms: number) => void;
  onSkip: (deltaMs: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSpeed: (speed: number) => void;
  onJumpQueue: (id: string) => void;
  onRegisterBack?: (handler: (() => boolean) | null) => void;
  anchorRect?: {
    left: number;
    top: number;
    width: number;
    height: number;
    hostWidth?: number;
    hostHeight?: number;
  } | null;
  isClosing?: boolean;
  onCloseComplete?: () => void;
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
  sleepTimer,
  onClose,
  onOpenLocation,
  onToggle,
  onSeek,
  onSkip,
  onPrev,
  onNext,
  onSpeed,
  onJumpQueue,
  onRegisterBack,
  anchorRect = null,
  isClosing = false,
  onCloseComplete,
}) => {
  const phoneMode = usePhoneMode();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);
  const [panelTab, setPanelTab] = useState<'transcript' | 'queue'>('transcript');
  const [mobileView, setMobileView] = useState<'stage' | 'transcript' | 'queue'>('stage');
  const [showSleepSheet, setShowSleepSheet] = useState(false);

  // Morph animation state (GPU compositor only for silky 120Hz)
  const [morphReady, setMorphReady] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const dragStartRef = useRef<{ y: number; t: number } | null>(null);

  const collapsedTransform = useMemo(() => {
    if (!anchorRect || typeof window === 'undefined') {
      return 'translate3d(0, 92%, 0) scale(0.92)';
    }
    const parent = rootRef.current?.offsetParent as HTMLElement | null;
    const hostW = anchorRect.hostWidth || parent?.clientWidth || window.innerWidth;
    const hostH = anchorRect.hostHeight || parent?.clientHeight || window.innerHeight;
    const sx = Math.max(0.2, Math.min(1, anchorRect.width / Math.max(1, hostW)));
    const sy = Math.max(0.08, Math.min(1, anchorRect.height / Math.max(1, hostH)));
    const tx = anchorRect.left + anchorRect.width / 2 - hostW / 2;
    const ty = anchorRect.top + anchorRect.height / 2 - hostH / 2;
    return `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }, [anchorRect]);

  useLayoutEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setMorphReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    if (!isClosing) return;
    const timer = window.setTimeout(() => {
      onCloseComplete?.();
    }, 340);
    return () => window.clearTimeout(timer);
  }, [isClosing, onCloseComplete]);

  // Register layered back handler: Sleep sheet -> Transcript/Queue sub-view -> collapse player
  useEffect(() => {
    if (!onRegisterBack) return;
    onRegisterBack(() => {
      if (showSleepSheet) {
        setShowSleepSheet(false);
        return true;
      }
      if (mobileView !== 'stage') {
        setMobileView('stage');
        return true;
      }
      return false;
    });
    return () => onRegisterBack(null);
  }, [mobileView, onRegisterBack, showSleepSheet]);

  const max = Math.max(1, durationMs);
  const shown = dragging ? dragValue : Math.min(positionMs, max);
  const frac = Math.max(0, Math.min(1, shown / max));
  const ytUrl = `https://www.youtube.com/watch?v=${track.id}&t=${Math.floor(positionMs / 1000)}s`;

  const isExpanded = morphReady && !isClosing;
  const dragProgress = Math.max(0, Math.min(1, dragY / 380));
  const dragScale = 1 - dragProgress * 0.14;
  const dragRadius = Math.round(dragProgress * 32);

  const stageTransform = sheetDragging
    ? `translate3d(0, ${dragY.toFixed(1)}px, 0) scale(${dragScale.toFixed(3)})`
    : isExpanded
      ? 'translate3d(0, 0, 0) scale(1)'
      : collapsedTransform;

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    dragStartRef.current = { y: e.clientY, t: performance.now() };
    setSheetDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHeaderPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStartRef.current) return;
    const dy = Math.max(0, e.clientY - dragStartRef.current.y);
    setDragY(dy);
  };
  const onHeaderPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStartRef.current) return;
    const dy = Math.max(0, e.clientY - dragStartRef.current.y);
    const dt = Math.max(1, performance.now() - dragStartRef.current.t);
    const velocity = dy / dt;
    dragStartRef.current = null;
    setSheetDragging(false);
    setDragY(0);
    if (dy > 95 || (dy > 38 && velocity > 0.55)) {
      haptics.tick();
      onClose();
    }
  };

  const renderQueuePanel = () => (
    <div className={`h-full overflow-y-auto ${phoneMode ? 'px-4 py-4' : 'px-4 sm:px-8 py-6'} space-y-2.5 max-w-2xl mx-auto w-full`}>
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
            className="w-full flex items-center gap-3 p-2.5 rounded-[20px] text-left cursor-pointer m3-spring hover:scale-[1.01]"
            style={{
              backgroundColor: current
                ? 'var(--md-primary-container)'
                : 'var(--md-surface-container-low)',
              color: current
                ? 'var(--md-on-primary-container)'
                : 'var(--md-on-surface)',
            }}
          >
            <span className="w-5 text-center text-xs font-semibold tabular-nums opacity-70 shrink-0">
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
      ref={rootRef}
      className={`${phoneMode ? 'absolute' : 'fixed'} inset-0 z-50 flex flex-col overflow-hidden`}
      style={{
        backgroundColor: 'var(--md-surface)',
        color: 'var(--md-on-surface)',
        transform: stageTransform,
        borderRadius: sheetDragging ? `${dragRadius}px` : isExpanded ? '0px' : '26px',
        opacity: isExpanded ? 1 : isClosing ? 0.35 : 0.72,
        transition: sheetDragging
          ? 'none'
          : isClosing
            ? 'transform 330ms cubic-bezier(0.32, 0, 0.25, 1), border-radius 320ms cubic-bezier(0.32, 0, 0.25, 1), opacity 280ms ease'
            : 'transform 420ms cubic-bezier(0.32, 1.12, 0.24, 1), border-radius 380ms cubic-bezier(0.2, 0.9, 0.25, 1), opacity 200ms ease',
        transformOrigin: 'center center',
        willChange: 'transform, opacity, border-radius',
        boxShadow: isExpanded ? 'none' : '0 24px 60px rgba(0,0,0,0.38)',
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

      {/* Interactive Morph Drag Handle */}
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerUp}
        className="relative z-20 flex flex-col items-center pt-2 pb-0.5 touch-none cursor-grab active:cursor-grabbing shrink-0"
      >
        <span
          aria-hidden="true"
          className="w-10 h-1 rounded-full opacity-35"
          style={{ backgroundColor: 'var(--md-on-surface-variant)' }}
        />
      </div>

      {/* Header */}
      <header
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerUp}
        className={`relative z-10 flex items-center justify-between gap-2 ${phoneMode ? 'px-4 h-12' : 'px-4 sm:px-6 h-14'} shrink-0 touch-none`}
      >
        <button
          type="button"
          onClick={() => {
            haptics.tick();
            onClose();
          }}
          aria-label="Close player"
          className="w-10 h-10 flex items-center justify-center cursor-pointer m3-morph-btn"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Mobile view switch */}
        <div
          className={`${phoneMode ? 'inline-flex' : 'lg:hidden inline-flex'} items-center gap-0.5 p-1 rounded-full`}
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
                className="h-8 px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors"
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
        {!phoneMode && (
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
        )}

        <a
          href={ytUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (playing) onToggle();
          }}
          aria-label="Open in YouTube"
          title="Open in YouTube"
          className="w-10 h-10 flex items-center justify-center m3-morph-btn"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
        >
          <ExternalLink className="w-4 h-4" />
        </a>
      </header>

      {/* Main Split Stage */}
      <div
        className={`relative z-10 flex-1 min-h-0 grid ${
          phoneMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-[minmax(360px,460px)_1fr]'
        }`}
      >
        {/* Left Stage: Artwork + Metadata + Wavy Seek + Transport */}
        <div
          className={`flex flex-col items-center justify-between ${
            phoneMode ? 'px-5 py-3' : 'px-6 sm:px-10 py-4 lg:py-6'
          } overflow-y-auto ${
            mobileView !== 'stage' ? (phoneMode ? 'hidden' : 'hidden lg:flex') : 'flex'
          }`}
        >
          {/* Morphing Expressive Artwork */}
          <div className="w-full flex-1 flex items-center justify-center py-2 min-h-[180px]">
            <div className={`${phoneMode ? 'w-52 h-52' : 'w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72'} relative`}>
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
          <div className="w-full max-w-md space-y-4 pt-2 pb-2">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenLocation();
              }}
              className="w-full text-center cursor-pointer rounded-2xl py-1 hover:opacity-80 transition-opacity"
            >
              <h1 className={`type-display-lg ${phoneMode ? 'text-[1.4rem]' : 'text-2xl sm:text-[1.75rem]'} leading-tight line-clamp-2`}>
                {displayTitle(track.title)}
              </h1>
              <p
                className="text-xs sm:text-sm mt-1 truncate"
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

            {/* Animated Wavy Seek Slider (true M3 Expressive split track, thick stroke, calm drift) */}
            <div className="space-y-1">
              <div className="relative h-10 flex items-center">
                <WavyLinearProgress
                  fraction={frac}
                  active={playing && !dragging}
                  height={16}
                  strokeWidth={5.5}
                  gapPx={7}
                />
                {/* Crisp M3 Expressive vertical pill thumb */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[7px] rounded-full"
                  style={{
                    left: `${frac * 100}%`,
                    height: dragging ? 34 : 26,
                    backgroundColor: 'var(--md-primary)',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
                    transition: 'height 160ms var(--m3-spring-spatial-bounce)',
                    willChange: 'left, height',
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
                    haptics.drag();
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
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => {
                  haptics.tap();
                  onPrev();
                }}
                aria-label="Previous episode"
                className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer disabled:opacity-30 shrink-0"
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
                className={`${phoneMode ? 'w-14 h-14' : 'w-14 h-14 sm:w-16 sm:h-16'} flex flex-col items-center justify-center m3-transport-btn cursor-pointer shrink-0`}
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
                className={`${phoneMode ? 'h-16' : 'h-16 sm:h-[74px]'} flex items-center justify-center m3-transport-btn cursor-pointer shadow-sm shrink-0`}
                style={{
                  width: playing ? (phoneMode ? 88 : 96) : phoneMode ? 110 : 124,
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
                className={`${phoneMode ? 'w-14 h-14' : 'w-14 h-14 sm:w-16 sm:h-16'} flex flex-col items-center justify-center m3-transport-btn cursor-pointer shrink-0`}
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
                className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer disabled:opacity-30 shrink-0"
                style={{
                  backgroundColor: 'var(--md-surface-container-high)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            </div>

            {/* Bottom Utility Row: Speed Selector + Sleep Timer Button */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <div
                className="inline-flex items-center gap-0.5 p-1 rounded-full"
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
                      className={`m3-connected-item h-8 ${phoneMode ? 'px-2.5' : 'px-3'} text-xs font-semibold tabular-nums cursor-pointer`}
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

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowSleepSheet(true);
                }}
                aria-label="Sleep timer"
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full text-xs font-semibold tabular-nums cursor-pointer m3-morph-btn whitespace-nowrap"
                style={{
                  backgroundColor: sleepTimer.active
                    ? 'var(--md-tertiary-container)'
                    : 'var(--md-surface-container-high)',
                  color: sleepTimer.active
                    ? 'var(--md-on-tertiary-container)'
                    : 'var(--md-on-surface)',
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>{sleepTimer.badgeLabel || 'Sleep'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Stage: Synced Transcript or Queue (desktop always visible, mobile via segmented toggle) */}
        <div
          className={`min-h-0 flex-col ${phoneMode ? '' : 'lg:border-l'} ${
            mobileView === 'stage' ? (phoneMode ? 'hidden' : 'hidden lg:flex') : 'flex'
          }`}
          style={{
            borderColor: 'color-mix(in srgb, var(--md-outline-variant) 45%, transparent)',
            backgroundColor: 'var(--md-surface-container-lowest)',
          }}
        >
          {phoneMode ? (
            <div className="flex-1 min-h-0 flex flex-col">
              {mobileView === 'transcript' ? renderTranscriptPanel() : renderQueuePanel()}
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 hidden lg:flex flex-col">
                {panelTab === 'transcript' ? renderTranscriptPanel() : renderQueuePanel()}
              </div>
              <div className="flex-1 min-h-0 flex lg:hidden flex-col">
                {mobileView === 'transcript' ? renderTranscriptPanel() : renderQueuePanel()}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Material 3 Expressive Sleep Timer Modal Bottom Sheet */}
      {showSleepSheet && (
        <div
          className="absolute inset-0 z-30 flex items-end justify-center bg-black/50"
          onClick={() => setShowSleepSheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Sleep timer options"
        >
          <div
            className="w-full max-w-md rounded-t-[32px] p-5 pb-6 space-y-5 shadow-2xl m3-sheet-enter"
            style={{
              backgroundColor: 'var(--md-surface-container-high)',
              color: 'var(--md-on-surface)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle + header */}
            <div className="space-y-3">
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full mx-auto opacity-35"
                style={{ backgroundColor: 'var(--md-on-surface-variant)' }}
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-9 h-9 rounded-2xl inline-flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--md-tertiary-container)',
                      color: 'var(--md-on-tertiary-container)',
                    }}
                  >
                    <Moon className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="type-title-expressive text-lg leading-tight">Sleep timer</h2>
                    <p
                      className="text-xs tabular-nums"
                      style={{ color: 'var(--md-on-surface-variant)' }}
                    >
                      {sleepTimer.active
                        ? sleepTimer.mode === 'duration'
                          ? `Pausing in ${sleepTimer.badgeLabel}`
                          : sleepTimer.mode === 'endOfEpisode'
                            ? 'Pausing at end of episode'
                            : 'Pausing at end of series'
                        : 'Pause playback automatically'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSleepSheet(false)}
                  aria-label="Close sleep timer"
                  className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer m3-morph-btn"
                  style={{
                    backgroundColor: 'var(--md-surface-container-highest)',
                    color: 'var(--md-on-surface)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Duration Presets */}
            <div className="grid grid-cols-3 gap-2">
              {SLEEP_PRESETS.map((mins) => {
                const isSelected =
                  sleepTimer.mode === 'duration' &&
                  Math.abs(sleepTimer.remainingSec - mins * 60) < 30;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      sleepTimer.startMinutes(mins);
                    }}
                    className="h-12 rounded-2xl text-sm font-semibold tabular-nums cursor-pointer m3-morph-btn"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--md-primary)'
                        : 'var(--md-surface-container-low)',
                      color: isSelected
                        ? 'var(--md-on-primary)'
                        : 'var(--md-on-surface)',
                    }}
                  >
                    {mins} min
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  sleepTimer.setEndMode('endOfEpisode');
                }}
                className="h-12 rounded-2xl text-xs font-semibold cursor-pointer m3-morph-btn px-2 leading-tight"
                style={{
                  backgroundColor:
                    sleepTimer.mode === 'endOfEpisode'
                      ? 'var(--md-primary)'
                      : 'var(--md-surface-container-low)',
                  color:
                    sleepTimer.mode === 'endOfEpisode'
                      ? 'var(--md-on-primary)'
                      : 'var(--md-on-surface)',
                }}
              >
                End of episode
              </button>
            </div>

            {/* End of Series button */}
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                sleepTimer.setEndMode('endOfQueue');
              }}
              className="w-full h-11 rounded-2xl text-sm font-semibold cursor-pointer m3-morph-btn"
              style={{
                backgroundColor:
                  sleepTimer.mode === 'endOfQueue'
                    ? 'var(--md-primary)'
                    : 'var(--md-surface-container-low)',
                color:
                  sleepTimer.mode === 'endOfQueue'
                    ? 'var(--md-on-primary)'
                    : 'var(--md-on-surface)',
              }}
            >
              End of series / queue
            </button>

            {/* Gentle fade-out toggle */}
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl"
              style={{ backgroundColor: 'var(--md-surface-container-low)' }}
            >
              <div>
                <div className="text-sm font-medium">Gentle fade-out</div>
                <p
                  className="text-xs"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  Softly lower volume over the last 30 seconds
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sleepTimer.fadeOut}
                onClick={() => {
                  haptics.toggle(!sleepTimer.fadeOut);
                  sleepTimer.setFadeOut(!sleepTimer.fadeOut);
                }}
                className="relative w-12 h-7 rounded-full p-0.5 cursor-pointer m3-spring shrink-0"
                style={{
                  backgroundColor: sleepTimer.fadeOut
                    ? 'var(--md-primary)'
                    : 'var(--md-surface-container-highest)',
                  border: sleepTimer.fadeOut ? 'none' : '1px solid var(--md-outline)',
                }}
              >
                <span
                  className="block rounded-full m3-spring"
                  style={{
                    width: sleepTimer.fadeOut ? 22 : 16,
                    height: sleepTimer.fadeOut ? 22 : 16,
                    transform: sleepTimer.fadeOut
                      ? 'translateX(20px)'
                      : 'translateX(2px) translateY(2px)',
                    backgroundColor: sleepTimer.fadeOut
                      ? 'var(--md-on-primary)'
                      : 'var(--md-outline)',
                  }}
                />
              </button>
            </div>

            {/* Active timer actions */}
            {sleepTimer.active && (
              <div className="flex items-center gap-2.5 pt-1">
                {sleepTimer.mode === 'duration' && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      sleepTimer.extendMinutes(5);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-full text-sm font-semibold cursor-pointer m3-morph-btn"
                    style={{
                      backgroundColor: 'var(--md-secondary-container)',
                      color: 'var(--md-on-secondary-container)',
                    }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>5 min</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    sleepTimer.cancel();
                    setShowSleepSheet(false);
                  }}
                  className="flex-1 h-11 rounded-full text-sm font-semibold cursor-pointer m3-morph-btn"
                  style={{
                    backgroundColor: 'var(--md-error-container)',
                    color: 'var(--md-on-error-container)',
                  }}
                >
                  Turn off
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
