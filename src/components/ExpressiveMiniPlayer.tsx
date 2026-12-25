import React from 'react';
import { Pause, Play, SkipForward } from 'lucide-react';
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
  onToggle,
  onNext,
  onOpen,
}) => {
  const frac = durationMs > 0 ? Math.max(0, Math.min(1, positionMs / durationMs)) : 0;

  return (
    <div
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
      className="mx-auto w-full max-w-4xl rounded-[28px] px-3 py-2.5 flex flex-col gap-2 cursor-pointer shadow-md m3-spring hover:shadow-lg"
      style={{
        backgroundColor: 'var(--md-surface-container-highest)',
        color: 'var(--md-on-surface)',
      }}
    >
      <div className="flex items-center gap-3">
        {buffering ? (
          <ContainedLoadingIndicator size={46} label="Buffering" />
        ) : (
          <Thumb
            src={thumb}
            localObjectUrl={localThumbUrl}
            className="w-[46px] h-[46px] shrink-0"
            roundedClass="rounded-[16px]"
          />
        )}

        <div className="flex-1 min-w-0">
          <div className="type-title-expressive text-sm sm:text-base truncate leading-tight">
            {title}
          </div>
          <div
            className="text-xs truncate mt-0.5 leading-tight"
            style={{ color: 'var(--md-on-surface-variant)' }}
          >
            {subtitle}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasNext && (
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

      <WavyLinearProgress fraction={frac} active={playing} height={7} />
    </div>
  );
};
