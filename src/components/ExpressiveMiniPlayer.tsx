import React from 'react';
import { Moon, Pause, Play, SkipForward } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import { haptics } from '../utils/haptics';
import { ContainedLoadingIndicator, WavyLinearProgress } from './ExpressiveShapes';
import { Thumb } from './Thumb';

interface ExpressiveMiniPlayerProps {
  title: string;
  subtitle: string;
  thumb: string | null;
  localThumbUrl?: string | null;
  playing: boolean;
  buffering: boolean;
  hasNext: boolean;
  positionMs: number;
  durationMs: number;
  sleepLabel?: string | null;
  hidden?: boolean;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onToggle: () => void;
  onNext: () => void;
  onOpen: () => void;
}

export const ExpressiveMiniPlayer: React.FC<ExpressiveMiniPlayerProps> = ({
  title,
  subtitle,
  thumb,
  localThumbUrl,
  playing,
  buffering,
  hasNext,
  positionMs,
  durationMs,
  sleepLabel,
  hidden = false,
  containerRef,
  onToggle,
  onNext,
  onOpen,
}) => {
  const phoneMode = usePhoneMode();
  const frac = durationMs > 0 ? Math.max(0, Math.min(1, positionMs / durationMs)) : 0;

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      onClick={() => {
        haptics.tap();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          haptics.tap();
          onOpen();
        }
      }}
      className="mx-auto w-full max-w-4xl rounded-[26px] px-2.5 py-2 flex flex-col gap-1.5 cursor-pointer shadow-md m3-spring"
      style={{
        backgroundColor: 'var(--md-surface-container-highest)',
        color: 'var(--md-on-surface)',
        opacity: hidden ? 0 : 1,
        transform: hidden ? 'scale(0.95) translate3d(0, 6px, 0)' : 'scale(1) translate3d(0, 0, 0)',
        pointerEvents: hidden ? 'none' : 'auto',
        transition:
          'opacity 220ms cubic-bezier(0.2, 0.9, 0.25, 1), transform 340ms cubic-bezier(0.38, 1.24, 0.22, 1)',
        willChange: 'transform, opacity',
      }}
    >
      <div className="flex items-center gap-2.5">
        {buffering ? (
          <ContainedLoadingIndicator size={44} label="Buffering" />
        ) : (
          <Thumb
            src={thumb}
            localObjectUrl={localThumbUrl}
            className="w-[44px] h-[44px] shrink-0"
            roundedClass="rounded-[15px]"
          />
        )}

        <div className="flex-1 min-w-0">
          <div className="type-title-expressive text-sm truncate leading-snug">
            {title}
          </div>
          <div
            className="flex items-center gap-1.5 text-[11px] truncate mt-0.5 leading-snug"
            style={{ color: 'var(--md-on-surface-variant)' }}
          >
            <span className="truncate">{subtitle}</span>
            {sleepLabel && (
              <span
                className="inline-flex items-center gap-1 shrink-0 font-semibold tabular-nums"
                style={{ color: 'var(--md-primary)' }}
              >
                <Moon className="w-3 h-3" />
                {sleepLabel}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasNext && !phoneMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                haptics.tap();
                onNext();
              }}
              aria-label="Next episode"
              className="hidden sm:flex w-10 h-10 items-center justify-center m3-morph-btn cursor-pointer"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              haptics.toggle(!playing);
              onToggle();
            }}
            aria-label={playing ? 'Pause' : 'Play'}
            className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            {playing ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>

      <WavyLinearProgress
        fraction={frac}
        active={playing}
        height={10}
        strokeWidth={4.2}
        gapPx={5}
      />
    </div>
  );
};
