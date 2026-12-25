import React, { useMemo, useState } from 'react';
import { Check, Pause, Play, Trash2 } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import type { Episode } from '../data/models';
import { isAiCaption } from '../data/models';
import { displayTitle, storyByline } from '../data/stories';
import { fmtMb, fmtSize, fmtTime, usableSaved } from '../data/api';
import { haptics } from '../utils/haptics';
import { WavyLinearProgress } from './ExpressiveShapes';
import { Thumb } from './Thumb';

type LibraryTab = 'all' | 'progress' | 'completed';

export const LibraryView: React.FC<{
  library: Episode[];
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  getSavedPosition: (id: string) => number;
  isCompleted: (id: string) => boolean;
  onPlay: (id: string) => void;
  onDelete: (ep: Episode) => void;
  onBrowseDiscover: () => void;
}> = ({
  library,
  thumbUrls,
  playingId,
  isPlaying,
  positionMs,
  getSavedPosition,
  isCompleted,
  onPlay,
  onDelete,
  onBrowseDiscover,
}) => {
  const phoneMode = usePhoneMode();
  const [tab, setTab] = useState<LibraryTab>('all');

  const totalBytes = useMemo(
    () => library.reduce((sum, ep) => sum + (ep.audioSize || 0), 0),
    [library],
  );
  const inProgressCount = useMemo(
    () =>
      library.filter(
        (ep) => ep.id === playingId || usableSaved(getSavedPosition(ep.id), ep.durationSec) > 0,
      ).length,
    [library, playingId, getSavedPosition],
  );
  const completedCount = useMemo(
    () => library.filter((ep) => isCompleted(ep.id)).length,
    [library, isCompleted],
  );

  const visible = useMemo(() => {
    if (tab === 'progress') {
      return library.filter(
        (ep) => ep.id === playingId || usableSaved(getSavedPosition(ep.id), ep.durationSec) > 0,
      );
    }
    if (tab === 'completed') {
      return library.filter((ep) => isCompleted(ep.id));
    }
    return library;
  }, [library, tab, playingId, getSavedPosition, isCompleted]);

  return (
    <div className={`flex-1 overflow-y-auto ${phoneMode ? 'px-4 pt-3 pb-6' : 'px-4 sm:px-6 lg:px-10 pt-6 pb-8'} m3-view-enter`}>
      <div className="max-w-5xl mx-auto space-y-5">
        <header>
          <p className="text-xs font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
            Offline storage
          </p>
          <h1 className={`type-display-xl ${phoneMode ? 'text-3xl' : 'text-4xl sm:text-5xl'}`}>Your Library</h1>
        </header>

        {/* Quiet expressive summary strip */}
        <div
          className="grid grid-cols-3 gap-3 p-5 rounded-[30px]"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <div>
            <div className="type-display-lg text-2xl sm:text-3xl tabular-nums">
              {library.length}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
              Saved offline
            </div>
          </div>
          <div>
            <div className="type-display-lg text-2xl sm:text-3xl tabular-nums">
              {inProgressCount}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
              In progress
            </div>
          </div>
          <div>
            <div className="type-display-lg text-2xl sm:text-3xl tabular-nums">
              {fmtMb(totalBytes)}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
              Audio used
            </div>
          </div>
        </div>

        {/* Connected Tab Switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          {(
            [
              { id: 'all', label: `Saved (${library.length})` },
              { id: 'progress', label: `In progress (${inProgressCount})` },
              { id: 'completed', label: `Finished (${completedCount})` },
            ] as Array<{ id: LibraryTab; label: string }>
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={active}
                onClick={() => {
                  haptics.tick();
                  setTab(item.id);
                }}
                className="m3-connected-item h-9 px-4 text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active
                    ? 'var(--md-primary)'
                    : 'var(--md-surface-container-high)',
                  color: active
                    ? 'var(--md-on-primary)'
                    : 'var(--md-on-surface-variant)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {visible.length === 0 ? (
          <div
            className="rounded-[32px] py-16 px-6 text-center space-y-4"
            style={{ backgroundColor: 'var(--md-surface-container-low)' }}
          >
            <h2 className="type-title-expressive text-xl">
              {library.length === 0 ? 'No offline stories yet' : 'Nothing in this filter'}
            </h2>
            <p
              className="text-sm max-w-sm mx-auto leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {library.length === 0
                ? 'Open any collection and tap download on an episode to save audio and synced Bengali transcripts locally.'
                : 'Switch tabs or continue listening to populate this section.'}
            </p>
            {library.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onBrowseDiscover();
                }}
                className="h-12 px-7 m3-morph-btn text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-primary)',
                  color: 'var(--md-on-primary)',
                }}
              >
                Explore stories
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((ep) => {
              const active = playingId === ep.id;
              const done = !(active && isPlaying) && isCompleted(ep.id);
              const saved = active ? positionMs : getSavedPosition(ep.id);
              const frac = done ? 1 : saved / Math.max(1, ep.durationSec * 1000);
              const cc = ep.hasCaptions ? (isAiCaption(ep.captionLang) ? 'AI CC' : 'CC') : null;

              return (
                <article
                  key={ep.id}
                  onClick={() => {
                    haptics.tap();
                    onPlay(ep.id);
                  }}
                  className="p-4 rounded-[26px] cursor-pointer m3-spring hover:scale-[1.006] space-y-3"
                  style={{
                    backgroundColor: active
                      ? 'var(--md-primary-container)'
                      : 'var(--md-surface-container-low)',
                    color: active
                      ? 'var(--md-on-primary-container)'
                      : 'var(--md-on-surface)',
                  }}
                >
                  <div className="flex items-center gap-4">
                    <Thumb
                      src={ep.thumb}
                      localObjectUrl={thumbUrls[ep.id]}
                      className="w-24 sm:w-28 aspect-video shrink-0"
                      roundedClass="rounded-2xl"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-base line-clamp-2 leading-snug">
                        {displayTitle(ep.title)}
                      </div>
                      <div className="text-xs mt-1 opacity-75 truncate tabular-nums">
                        {storyByline(ep.title, ep.playlist, ep.channel)} ·{' '}
                        {fmtTime(ep.durationSec * 1000)} · {fmtSize(ep.audioSize)}
                        {cc ? ` · ${cc}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptics.tap();
                          onDelete(ep);
                        }}
                        aria-label="Delete download"
                        title="Delete download"
                        className="w-10 h-10 flex items-center justify-center m3-morph-btn cursor-pointer"
                        style={{
                          backgroundColor: 'var(--md-error-container)',
                          color: 'var(--md-on-error-container)',
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptics.toggle(!(active && isPlaying));
                          onPlay(ep.id);
                        }}
                        aria-label={active && isPlaying ? 'Pause' : 'Play'}
                        className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer"
                        style={{
                          backgroundColor: 'var(--md-primary)',
                          color: 'var(--md-on-primary)',
                        }}
                      >
                        {done ? (
                          <Check className="w-5 h-5" />
                        ) : active && isPlaying ? (
                          <Pause className="w-5 h-5 fill-current" />
                        ) : (
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  {(frac > 0.01 || active) && (
                    <WavyLinearProgress
                      fraction={frac}
                      active={active && isPlaying}
                      height={8}
                    />
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
