import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  Pause,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import type { DlState, Episode, Load, PlaylistStub, VideoStub } from '../data/models';
import { isAiCaption } from '../data/models';
import { bnDigits, groupStories, type SeriesStory, type StoryItem } from '../data/stories';
import { estimateBytes, fmtSize, fmtTime } from '../data/api';
import { haptics } from '../utils/haptics';
import {
  ContainedLoadingIndicator,
  ExpressiveRing,
  MorphArtworkFrame,
  WavyLinearProgress,
} from './ExpressiveShapes';
import { Thumb } from './Thumb';

export interface CollectionEnv {
  downloads: Record<string, DlState>;
  libraryById: Record<string, Episode>;
  captions: Record<string, boolean>;
  bundledIds: Set<string>;
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  compact: boolean;
  getSavedPosition: (id: string) => number;
  isCompleted: (id: string) => boolean;
}

type StoryFilter = 'all' | 'series' | 'single' | 'saved';

export const CollectionView: React.FC<{
  playlist: PlaylistStub;
  subtitleLabel?: string;
  state: Load<VideoStub[]>;
  seriesKey: string | null;
  refreshing: boolean;
  env: CollectionEnv;
  onBack: () => void;
  onRefresh: () => void;
  onOpenSeries: (key: string) => void;
  onDownloadAll: (videos: VideoStub[], playlist: PlaylistStub) => void;
  onDownload: (video: VideoStub, playlist: PlaylistStub) => void;
  onPlay: (video: VideoStub, playlist: PlaylistStub) => void;
  onDelete: (ep: Episode) => void;
}> = ({
  playlist,
  subtitleLabel,
  state,
  seriesKey,
  refreshing,
  env,
  onBack,
  onRefresh,
  onOpenSeries,
  onDownloadAll,
  onDownload,
  onPlay,
  onDelete,
}) => {
  const phoneMode = usePhoneMode();
  const [filter, setFilter] = useState<StoryFilter>('all');

  const allItems: StoryItem[] = useMemo(
    () => (state.kind === 'ok' ? groupStories(state.value) : []),
    [state],
  );

  const activeSeries: SeriesStory | null = useMemo(() => {
    if (!seriesKey) return null;
    return (
      allItems.find((it): it is SeriesStory => it.kind === 'series' && it.key === seriesKey) ??
      null
    );
  }, [allItems, seriesKey]);

  const filteredItems = useMemo(() => {
    if (filter === 'series') return allItems.filter((it) => it.kind === 'series');
    if (filter === 'single') return allItems.filter((it) => it.kind === 'single');
    if (filter === 'saved') {
      return allItems.filter((it) =>
        it.kind === 'single'
          ? Boolean(env.libraryById[it.video.id])
          : it.parts.some((p) => Boolean(env.libraryById[p.video.id])),
      );
    }
    return allItems;
  }, [allItems, filter, env.libraryById]);

  const firstVideo = activeSeries
    ? activeSeries.parts[0]?.video
    : state.kind === 'ok'
      ? state.value[0]
      : undefined;

  const downloadTargetVideos = activeSeries
    ? activeSeries.parts.map((p) => p.video)
    : state.kind === 'ok'
      ? state.value
      : [];

  const totalMinutes = useMemo(() => {
    const secs = activeSeries
      ? activeSeries.parts.reduce((s, p) => s + p.video.durationSec, 0)
      : state.kind === 'ok'
        ? state.value.reduce((s, v) => s + v.durationSec, 0)
        : 0;
    return Math.round(secs / 60);
  }, [activeSeries, state]);

  const heading = activeSeries ? activeSeries.title : playlist.name;
  const heroThumb = activeSeries ? activeSeries.parts[0]?.video.thumb : playlist.thumb;

  return (
    <div
      className={`flex-1 overflow-y-auto ${
        phoneMode ? 'px-4 pt-3 pb-8' : 'px-4 sm:px-6 lg:px-10 pt-5 pb-10'
      } m3-view-enter`}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onBack();
            }}
            className="inline-flex items-center gap-2 h-10 pl-3 pr-4 rounded-full text-sm font-medium cursor-pointer m3-morph-btn"
            style={{
              backgroundColor: 'var(--md-surface-container-high)',
              color: 'var(--md-on-surface)',
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="truncate max-w-[180px]">
              {activeSeries ? playlist.name.split(' - ')[0] : 'Back'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onRefresh();
            }}
            disabled={refreshing}
            aria-label="Refresh collection"
            className="w-10 h-10 flex items-center justify-center cursor-pointer m3-morph-btn disabled:opacity-50"
            style={{
              backgroundColor: 'var(--md-surface-container-high)',
              color: 'var(--md-on-surface)',
            }}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'm3-spin' : ''}`} />
          </button>
        </div>

        {/* Expressive Hero Header */}
        <section
          className={`rounded-[30px] ${
            phoneMode
              ? 'p-5 flex flex-col items-center text-center gap-4'
              : 'p-6 sm:p-8 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 sm:gap-8 items-center'
          }`}
          style={{
            backgroundColor: 'var(--md-surface-container-low)',
          }}
        >
          <MorphArtworkFrame
            variant={activeSeries ? 'burst' : 'squircle'}
            className={`${phoneMode ? 'w-32 h-32' : 'w-40 h-40 sm:w-48 sm:h-48'} mx-auto ${
              phoneMode ? '' : 'md:mx-0'
            } shrink-0`}
          >
            <Thumb
              src={heroThumb}
              alt={heading}
              className="w-full h-full"
              roundedClass="rounded-none"
            />
          </MorphArtworkFrame>

          <div className={`space-y-2.5 min-w-0 ${phoneMode ? 'text-center' : 'text-center md:text-left'}`}>
            <p className="text-xs font-medium" style={{ color: 'var(--md-primary)' }}>
              {activeSeries ? 'Multi-part story' : subtitleLabel || 'Collection'}
              {downloadTargetVideos.length > 0
                ? ` · ${downloadTargetVideos.length} episodes`
                : ''}
              {totalMinutes > 0 ? ` · ${totalMinutes} min` : ''}
            </p>
            <h1 className={`type-display-lg ${phoneMode ? 'text-2xl' : 'text-3xl sm:text-4xl'} leading-tight line-clamp-3`}>
              {heading}
            </h1>
            {activeSeries && (
              <p className="text-xs sm:text-sm" style={{ color: 'var(--md-on-surface-variant)' }}>
                {playlist.name}
              </p>
            )}

            <div
              className={`flex flex-wrap items-center gap-2 pt-2 ${
                phoneMode ? 'justify-center' : 'justify-center md:justify-start'
              }`}
            >
              {firstVideo && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onPlay(firstVideo, playlist);
                  }}
                  className="inline-flex items-center gap-2 h-11 px-6 m3-morph-btn text-sm font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-primary)',
                    color: 'var(--md-on-primary)',
                  }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play first</span>
                </button>
              )}
              {downloadTargetVideos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onDownloadAll(downloadTargetVideos, playlist);
                  }}
                  className="inline-flex items-center gap-2 h-11 px-5 m3-morph-btn text-sm font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-secondary-container)',
                    color: 'var(--md-on-secondary-container)',
                  }}
                >
                  <Download className="w-4 h-4" />
                  <span>Save all</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Loading / Error */}
        {state.kind === 'loading' && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <ContainedLoadingIndicator size={68} label="Loading episodes" />
            <p className="text-sm" style={{ color: 'var(--md-on-surface-variant)' }}>
              Loading episodes…
            </p>
          </div>
        )}

        {state.kind === 'err' && (
          <div
            className="rounded-[28px] p-10 text-center max-w-md mx-auto"
            style={{ backgroundColor: 'var(--md-surface-container-high)' }}
          >
            <h2 className="type-title-expressive text-lg">Couldn&apos;t load playlist</h2>
            <p
              className="text-sm mt-2 mb-5 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {state.message}
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="h-11 px-6 m3-morph-btn text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--md-primary)',
                color: 'var(--md-on-primary)',
              }}
            >
              Try again
            </button>
          </div>
        )}

        {/* Series Parts List */}
        {state.kind === 'ok' && activeSeries && (
          <div className="space-y-3">
            {activeSeries.parts.map((part) => (
              <EpisodeCard
                key={part.video.id}
                video={part.video}
                title={part.label}
                subtitle={null}
                playlist={playlist}
                env={env}
                onPlay={onPlay}
                onDownload={onDownload}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}

        {/* Playlist Stories List with Connected Filter */}
        {state.kind === 'ok' && !activeSeries && (
          <div className="space-y-5">
            {allItems.some((it) => it.kind === 'series') && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-full"
                style={{ backgroundColor: 'var(--md-surface-container-low)' }}
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'series', label: 'Series' },
                    { id: 'single', label: 'Single' },
                    { id: 'saved', label: 'Saved' },
                  ] as Array<{ id: StoryFilter; label: string }>
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-active={active}
                      onClick={() => {
                        haptics.tick();
                        setFilter(tab.id);
                      }}
                      className="m3-connected-item h-9 px-4 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'var(--md-primary)'
                          : 'var(--md-surface-container-high)',
                        color: active
                          ? 'var(--md-on-primary)'
                          : 'var(--md-on-surface-variant)',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {filteredItems.length === 0 ? (
              <div
                className="rounded-[28px] py-14 text-center text-sm"
                style={{
                  backgroundColor: 'var(--md-surface-container-low)',
                  color: 'var(--md-on-surface-variant)',
                }}
              >
                No stories match this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => {
                  if (item.kind === 'series') {
                    const savedCount = item.parts.filter((p) =>
                      Boolean(env.libraryById[p.video.id]),
                    ).length;
                    const mins = Math.floor(
                      item.parts.reduce((s, p) => s + p.video.durationSec, 0) / 60,
                    );
                    const total = Math.max(
                      item.parts.length,
                      ...item.parts.map((p) => p.total ?? 0),
                    );
                    const partsLabel =
                      total > item.parts.length
                        ? `${bnDigits(item.parts.length)} পর্ব (মোট ${bnDigits(total)})`
                        : `${bnDigits(item.parts.length)} পর্ব`;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onOpenSeries(item.key);
                        }}
                        className="group w-full text-left p-4 rounded-[26px] cursor-pointer m3-spring hover:scale-[1.006] active:scale-[0.99] flex items-center gap-4"
                        style={{
                          backgroundColor: 'var(--md-surface-container-high)',
                          color: 'var(--md-on-surface)',
                        }}
                      >
                        <Thumb
                          src={item.parts[0]?.video.thumb}
                          className="w-24 sm:w-28 aspect-video shrink-0"
                          roundedClass="rounded-2xl"
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="type-title-expressive text-base sm:text-lg line-clamp-2 leading-snug">
                            {item.title}
                          </h3>
                          <p
                            className="text-xs sm:text-sm mt-1 tabular-nums"
                            style={{ color: 'var(--md-on-surface-variant)' }}
                          >
                            {partsLabel} · {bnDigits(mins)} মিনিট
                            {savedCount > 0 ? ` · ${bnDigits(savedCount)}টি ডাউনলোড করা` : ''}
                          </p>
                        </div>
                        <span
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform"
                          style={{
                            backgroundColor: 'var(--md-secondary-container)',
                            color: 'var(--md-on-secondary-container)',
                          }}
                          aria-hidden="true"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </span>
                      </button>
                    );
                  }

                  return (
                    <EpisodeCard
                      key={item.key}
                      video={item.video}
                      title={item.title}
                      subtitle={item.partTag}
                      playlist={playlist}
                      env={env}
                      onPlay={onPlay}
                      onDownload={onDownload}
                      onDelete={onDelete}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const EpisodeCard: React.FC<{
  video: VideoStub;
  title: string;
  subtitle: string | null;
  playlist: PlaylistStub;
  env: CollectionEnv;
  onPlay: (video: VideoStub, playlist: PlaylistStub) => void;
  onDownload: (video: VideoStub, playlist: PlaylistStub) => void;
  onDelete: (ep: Episode) => void;
}> = ({ video, title, subtitle, playlist, env, onPlay, onDownload, onDelete }) => {
  const dl = env.downloads[video.id];
  const ep = env.libraryById[video.id];
  const active = env.playingId === video.id;
  const done = !(active && env.isPlaying) && env.isCompleted(video.id);
  const posMs = active ? env.positionMs : env.getSavedPosition(video.id);
  const totalMs = Math.max(1, video.durationSec * 1000);
  const frac = done ? 1 : posMs / totalMs;
  const downloading = !ep && dl && !dl.error;

  const ccText = ep
    ? !ep.hasCaptions
      ? null
      : isAiCaption(ep.captionLang)
        ? 'AI CC'
        : 'CC'
    : env.captions[video.id] === true
      ? 'CC'
      : env.bundledIds.has(video.id)
        ? 'AI CC'
        : null;

  const statusText = done
    ? 'Completed'
    : posMs > 5000 && posMs < totalMs - 10_000
      ? `${fmtTime(posMs)} / ${fmtTime(totalMs)}`
      : fmtTime(totalMs);

  const meta = [
    subtitle,
    statusText,
    ep ? fmtSize(ep.audioSize) : `~${fmtSize(estimateBytes(video.durationSec, env.compact))}`,
    ccText,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article
      onClick={() => {
        haptics.tap();
        onPlay(video, playlist);
      }}
      className="p-4 rounded-[26px] cursor-pointer m3-spring hover:scale-[1.005] active:scale-[0.99] space-y-3"
      style={{
        backgroundColor: active
          ? 'var(--md-primary-container)'
          : 'var(--md-surface-container-low)',
        color: active ? 'var(--md-on-primary-container)' : 'var(--md-on-surface)',
      }}
    >
      <div className="flex items-center gap-4">
        <Thumb
          src={ep?.thumb || video.thumb}
          localObjectUrl={env.thumbUrls[video.id]}
          className="w-24 sm:w-28 aspect-video shrink-0"
          roundedClass="rounded-2xl"
        />

        <div className="flex-1 min-w-0">
          <h3 className="type-title-expressive text-base leading-snug line-clamp-2">{title}</h3>
          <p className="text-xs mt-1 opacity-75 tabular-nums">{meta}</p>
          {dl?.error && (
            <p className="text-xs mt-1" style={{ color: 'var(--md-error)' }}>
              {dl.error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {downloading ? (
            <div className="flex items-center gap-2 px-1">
              <ExpressiveRing progress={dl.progress} size={32} />
            </div>
          ) : ep ? (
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
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                haptics.tap();
                onDownload(video, playlist);
              }}
              aria-label="Download episode"
              title={dl?.error ? 'Retry download' : 'Download offline'}
              className="w-10 h-10 flex items-center justify-center m3-morph-btn cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-container-highest)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Download className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              haptics.toggle(!(active && env.isPlaying));
              onPlay(video, playlist);
            }}
            aria-label={active && env.isPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 flex items-center justify-center m3-morph-btn cursor-pointer"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            {done ? (
              <Check className="w-5 h-5" />
            ) : active && env.isPlaying ? (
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
          active={active && env.isPlaying}
          height={11}
          strokeWidth={4.4}
        />
      )}
    </article>
  );
};
