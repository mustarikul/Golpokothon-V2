import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Pause, Play, Trash2 } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import type { Episode, HistoryEntry } from '../data/models';
import { isAiCaption } from '../data/models';
import { displayTitle, storyByline } from '../data/stories';
import { fmtMb, fmtSize, fmtTime, usableSaved } from '../data/api';
import { haptics } from '../utils/haptics';
import { WavyLinearProgress } from './ExpressiveShapes';
import { Thumb } from './Thumb';

type LibraryTab = 'all' | 'progress' | 'completed';

interface UnifiedItem {
  id: string;
  title: string;
  channel: string;
  playlist: string | null;
  playlistUrl: string | null;
  durationSec: number;
  thumb: string | null;
  lastPlayedAt: number;
  offline: Episode | null;
  savedPosMs: number;
  completed: boolean;
}

export const LibraryView: React.FC<{
  library: Episode[];
  history: HistoryEntry[];
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  getSavedPosition: (id: string) => number;
  getLastPlayed: (id: string) => number;
  isCompleted: (id: string) => boolean;
  onPlay: (id: string) => void;
  onDelete: (ep: Episode) => void;
  onToggleCompleted: (item: HistoryEntry, done: boolean) => void;
  onBrowseDiscover: () => void;
}> = ({
  library,
  history,
  thumbUrls,
  playingId,
  isPlaying,
  positionMs,
  getSavedPosition,
  getLastPlayed,
  isCompleted,
  onPlay,
  onDelete,
  onToggleCompleted,
  onBrowseDiscover,
}) => {
  const phoneMode = usePhoneMode();
  const [tab, setTab] = useState<LibraryTab>('all');

  const totalBytes = useMemo(
    () => library.reduce((sum, ep) => sum + (ep.audioSize || 0), 0),
    [library],
  );

  const unifiedList = useMemo<UnifiedItem[]>(() => {
    const map = new Map<string, UnifiedItem>();
    for (const ep of library) {
      map.set(ep.id, {
        id: ep.id,
        title: ep.title,
        channel: ep.channel,
        playlist: ep.playlist,
        playlistUrl: ep.playlistUrl,
        durationSec: ep.durationSec,
        thumb: ep.thumb,
        lastPlayedAt: getLastPlayed(ep.id),
        offline: ep,
        savedPosMs: getSavedPosition(ep.id),
        completed: isCompleted(ep.id),
      });
    }
    for (const h of history) {
      const existing = map.get(h.id);
      if (existing) {
        existing.lastPlayedAt = Math.max(existing.lastPlayedAt, h.lastPlayedAt || 0);
        existing.savedPosMs = Math.max(existing.savedPosMs, h.positionMs || 0);
        existing.completed = isCompleted(h.id) || h.completed;
      } else {
        map.set(h.id, {
          id: h.id,
          title: h.title,
          channel: h.channel,
          playlist: h.playlist,
          playlistUrl: h.playlistUrl,
          durationSec: h.durationSec,
          thumb: h.thumb,
          lastPlayedAt: Math.max(getLastPlayed(h.id), h.lastPlayedAt || 0),
          offline: null,
          savedPosMs: Math.max(getSavedPosition(h.id), h.positionMs || 0),
          completed: isCompleted(h.id) || h.completed,
        });
      }
    }
    return Array.from(map.values());
  }, [library, history, getSavedPosition, getLastPlayed, isCompleted]);

  const inProgressItems = useMemo(
    () =>
      unifiedList
        .filter((it) => {
          if (it.id === playingId) return true;
          if (it.completed) return false;
          return usableSaved(it.savedPosMs, it.durationSec) > 0;
        })
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
    [unifiedList, playingId],
  );

  const completedItems = useMemo(
    () =>
      unifiedList
        .filter((it) => it.completed && !(it.id === playingId && isPlaying))
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
    [unifiedList, playingId, isPlaying],
  );

  const visible: UnifiedItem[] = useMemo(() => {
    if (tab === 'progress') return inProgressItems;
    if (tab === 'completed') return completedItems;
    return unifiedList
      .filter((it) => Boolean(it.offline))
      .sort((a, b) => (b.offline?.downloadedAt || 0) - (a.offline?.downloadedAt || 0));
  }, [tab, inProgressItems, completedItems, unifiedList]);

  return (
    <div
      className={`flex-1 overflow-y-auto ${
        phoneMode ? 'px-4 pt-3 pb-6' : 'px-4 sm:px-6 lg:px-10 pt-6 pb-8'
      } m3-view-enter`}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <header>
          <p className="text-xs font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
            History & offline storage
          </p>
          <h1 className={`type-display-xl ${phoneMode ? 'text-3xl' : 'text-4xl sm:text-5xl'}`}>
            Your Library
          </h1>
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
              {inProgressItems.length}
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
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-full"
            style={{ backgroundColor: 'var(--md-surface-container-low)' }}
          >
            {(
              [
                { id: 'all', label: `Saved (${library.length})` },
                { id: 'progress', label: `In progress (${inProgressItems.length})` },
                { id: 'completed', label: `Completed (${completedItems.length})` },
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
                  className={`m3-connected-item h-9 ${
                    phoneMode ? 'px-3.5 text-xs' : 'px-4 text-xs sm:text-sm'
                  } font-semibold tabular-nums whitespace-nowrap cursor-pointer`}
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
        </div>

        {visible.length === 0 ? (
          <div
            className="rounded-[32px] py-16 px-6 text-center space-y-4"
            style={{ backgroundColor: 'var(--md-surface-container-low)' }}
          >
            <h2 className="type-title-expressive text-xl">
              {tab === 'all'
                ? 'No offline stories yet'
                : tab === 'progress'
                  ? 'No stories in progress'
                  : 'No completed episodes yet'}
            </h2>
            <p
              className="text-sm max-w-sm mx-auto leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {tab === 'all'
                ? 'Open any collection and tap download on an episode to save audio and synced Bengali transcripts locally.'
                : tab === 'progress'
                  ? 'Start listening to any story — streamed or offline — and your position will be saved here automatically.'
                  : 'Finish an episode or tap the check icon to mark it completed.'}
            </p>
            {tab === 'all' && library.length === 0 && (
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
            {visible.map((item) => {
              const ep = item.offline;
              const active = playingId === item.id;
              const done = !(active && isPlaying) && item.completed;
              const saved = active ? positionMs : item.savedPosMs;
              const frac = done ? 1 : saved / Math.max(1, item.durationSec * 1000);
              const cc = ep?.hasCaptions
                ? isAiCaption(ep.captionLang)
                  ? 'AI CC'
                  : 'CC'
                : null;
              const historyPayload: HistoryEntry = {
                id: item.id,
                title: item.title,
                channel: item.channel,
                playlist: item.playlist,
                playlistUrl: item.playlistUrl,
                durationSec: item.durationSec,
                thumb: item.thumb,
                positionMs: done ? 0 : saved,
                completed: item.completed,
                lastPlayedAt: item.lastPlayedAt || Date.now(),
              };

              return (
                <article
                  key={item.id}
                  onClick={() => {
                    haptics.tap();
                    onPlay(item.id);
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
                  <div className="flex items-center gap-3.5">
                    <Thumb
                      src={item.thumb}
                      localObjectUrl={thumbUrls[item.id]}
                      className="w-20 sm:w-28 aspect-video shrink-0"
                      roundedClass="rounded-2xl"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm sm:text-base line-clamp-2 leading-snug">
                        {displayTitle(item.title)}
                      </div>
                      <div className="text-[11px] sm:text-xs mt-1 opacity-75 truncate tabular-nums">
                        {storyByline(item.title, item.playlist, item.channel)} ·{' '}
                        {done
                          ? 'Completed'
                          : saved > 5000
                            ? `${fmtTime(saved)} / ${fmtTime(item.durationSec * 1000)}`
                            : fmtTime(item.durationSec * 1000)}
                        {ep ? ` · ${fmtSize(ep.audioSize)}` : ' · Streamed'}
                        {cc ? ` · ${cc}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptics.confirm();
                          onToggleCompleted(historyPayload, !done);
                        }}
                        aria-label={done ? 'Mark as not completed' : 'Mark as completed'}
                        title={done ? 'Mark as unfinished' : 'Mark as completed'}
                        className="w-9 h-9 flex items-center justify-center m3-morph-btn cursor-pointer"
                        style={{
                          backgroundColor: done
                            ? 'var(--md-tertiary-container)'
                            : 'var(--md-surface-container-highest)',
                          color: done
                            ? 'var(--md-on-tertiary-container)'
                            : 'var(--md-on-surface-variant)',
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>

                      {ep && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            haptics.warn();
                            onDelete(ep);
                          }}
                          aria-label="Delete download"
                          title="Delete download"
                          className="w-9 h-9 flex items-center justify-center m3-morph-btn cursor-pointer"
                          style={{
                            backgroundColor: 'var(--md-error-container)',
                            color: 'var(--md-on-error-container)',
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptics.toggle(!(active && isPlaying));
                          onPlay(item.id);
                        }}
                        aria-label={active && isPlaying ? 'Pause' : 'Play'}
                        className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center m3-morph-btn cursor-pointer"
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
                      height={11}
                      strokeWidth={4.4}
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
