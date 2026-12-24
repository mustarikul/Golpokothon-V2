import React from 'react';
import { Pause, Play } from 'lucide-react';
import { ContainedLoader, WavyProgressLine } from './Icons';
import { Thumb } from './Thumb';

interface MiniPlayerProps {
  title: string;
  subtitle: string;
  thumb: string | null;
  localThumbUrl?: string | null;
  playing: boolean;
  buffering: boolean;
  positionMs: number;
  durationMs: number;
  onToggle: () => void;
  onOpen: () => void;
}

/** Floating pill player matching AppRoot.kt MiniPlayer: round artwork, title, wavy progress, tonal toggle. */
export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  title,
  subtitle,
  thumb,
  localThumbUrl,
  playing,
  buffering,
  positionMs,
  durationMs,
  onToggle,
  onOpen,
}) => {
  const frac = durationMs > 0 ? Math.max(0, Math.min(1, positionMs / durationMs)) : 0;

  return (
    <div className="px-4 py-2 max-w-2xl mx-auto w-full">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        className="w-full h-[70px] rounded-full px-2 flex items-center gap-3.5 shadow-md cursor-pointer transition-transform active:scale-[0.99]"
        style={{
          backgroundColor: 'var(--md-background)',
          color: 'var(--md-on-background)',
          border: '1px solid var(--md-primary)',
        }}
      >
        {buffering ? (
          <ContainedLoader size={52} />
        ) : (
          <Thumb
            src={thumb}
            localObjectUrl={localThumbUrl}
            className="w-[52px] h-[52px]"
            roundedClass="rounded-full"
          />
        )}

        <div className="flex-1 min-w-0">
          <div className="font-chunky text-sm sm:text-base truncate leading-tight">{title}</div>
          <div
            className="text-xs truncate leading-tight mt-0.5 mb-1"
            style={{ color: 'var(--md-on-surface-variant)' }}
          >
            {subtitle}
          </div>
          <WavyProgressLine fraction={frac} playing={playing} />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-label={playing ? 'Pause' : 'Play'}
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 mr-0.5"
          style={{
            backgroundColor: playing ? 'var(--md-primary)' : 'var(--md-secondary-container)',
            color: playing ? 'var(--md-on-primary)' : 'var(--md-on-secondary-container)',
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
  );
};
