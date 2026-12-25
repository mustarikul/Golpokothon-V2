import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Play, RefreshCw, Search, X } from 'lucide-react';
import { ChannelId } from '../data/channels';
import type { Episode, Load, PlaylistStub } from '../data/models';
import { displayTitle, sortedByName, storyByline } from '../data/stories';
import { fmtTime, usableSaved } from '../data/api';
import { haptics } from '../utils/haptics';
import {
  ContainedLoadingIndicator,
  MorphArtworkFrame,
  WavyLinearProgress,
} from './ExpressiveShapes';
import { Thumb } from './Thumb';

export type ChannelFilter = 'all' | ChannelId;

export interface TaggedPlaylist extends PlaylistStub {
  channel: ChannelId;
  channelLabel: string;
}

export const DiscoverView: React.FC<{
  greeting: string;
  channelFilter: ChannelFilter;
  onChannelFilter: (f: ChannelFilter) => void;
  shortState: Load<PlaylistStub[]>;
  longState: Load<PlaylistStub[]>;
  refreshing: boolean;
  library: Episode[];
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  getSavedPosition: (id: string) => number;
  getLastPlayed: (id: string) => number;
  onRefresh: () => void;
  onOpenPlaylist: (p: TaggedPlaylist) => void;
  onPlayEpisodeId: (id: string) => void;
}> = ({
  greeting,
  channelFilter,
  onChannelFilter,
  shortState,
  longState,
  refreshing,
  library,
  thumbUrls,
  playingId,
  isPlaying,
  positionMs,
  getSavedPosition,
  getLastPlayed,
  onRefresh,
  onOpenPlaylist,
  onPlayEpisodeId,
}) => {
  const [query, setQuery] = useState('');

  const allPlaylists: TaggedPlaylist[] = useMemo(() => {
    const out: TaggedPlaylist[] = [];
    if (shortState.kind === 'ok') {
      for (const p of shortState.value) {
        out.push({ ...p, channel: ChannelId.SHORT, channelLabel: 'Short' });
      }
    }
    if (longState.kind === 'ok') {
      for (const p of longState.value) {
        out.push({ ...p, channel: ChannelId.LONG, channelLabel: 'Long' });
      }
    }
    return sortedByName(out, (p) => p.name);
  }, [shortState, longState]);

  const filteredPlaylists = useMemo(() => {
    const byCh =
      channelFilter === 'all'
        ? allPlaylists
        : allPlaylists.filter((p) => p.channel === channelFilter);
    const q = query.trim().toLowerCase();
    if (!q) return byCh;
    return byCh.filter((p) => p.name.toLowerCase().includes(q));
  }, [allPlaylists, channelFilter, query]);

  const inProgress = useMemo(
    () =>
      library
        .filter(
          (ep) =>
            ep.id === playingId || usableSaved(getSavedPosition(ep.id), ep.durationSec) > 0,
        )
        .sort((a, b) => getLastPlayed(b.id) - getLastPlayed(a.id)),
    [library, playingId, getSavedPosition, getLastPlayed],
  );

  const heroEpisode = inProgress[0] ?? null;
  const heroPlaylist = !heroEpisode ? filteredPlaylists[0] ?? allPlaylists[0] ?? null : null;
  const carouselEpisodes = inProgress.slice(1, 7);

  const isLoading =
    (channelFilter === ChannelId.SHORT && shortState.kind === 'loading') ||
    (channelFilter === ChannelId.LONG && longState.kind === 'loading') ||
    (channelFilter === 'all' &&
      shortState.kind === 'loading' &&
      longState.kind === 'loading');

  const errorMessage =
    channelFilter === ChannelId.SHORT && shortState.kind === 'err'
      ? shortState.message
      : channelFilter === ChannelId.LONG && longState.kind === 'err'
        ? longState.message
        : shortState.kind === 'err' && longState.kind === 'err'
          ? shortState.message
          : null;

  const gridPlaylists = useMemo(() => {
    if (!heroEpisode && heroPlaylist && !query.trim()) {
      return filteredPlaylists.filter((p) => p.url !== heroPlaylist.url);
    }
    return filteredPlaylists;
  }, [filteredPlaylists, heroEpisode, heroPlaylist, query]);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 pt-6 pb-8 m3-view-enter">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Expressive Masthead & Controls Row */}
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p
              className="text-sm font-medium mb-1.5"
              style={{ color: 'var(--md-primary)' }}
            >
              {greeting}
            </p>
            <h1 className="type-display-xl text-4xl sm:text-5xl lg:text-[3.5rem]">
              গল্পকথন Audio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search field */}
            <div
              className="flex items-center gap-2.5 h-12 px-4 rounded-full w-full sm:w-72"
              style={{
                backgroundColor: 'var(--md-surface-container-high)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--md-on-surface-variant)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search writers or stories…"
                aria-label="Search playlists"
                className="bg-transparent border-0 outline-none flex-1 min-w-0 text-sm placeholder:opacity-65"
                style={{ color: 'var(--md-on-surface)' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setQuery('');
                  }}
                  aria-label="Clear search"
                  className="p-1 rounded-full cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onRefresh();
              }}
              disabled={refreshing}
              aria-label="Refresh channels"
              title="Refresh channels"
              className="w-12 h-12 shrink-0 flex items-center justify-center cursor-pointer m3-morph-btn disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              <RefreshCw className={`w-5 h-5 ${refreshing ? 'm3-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Expressive Connected Button Group: Channel Switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
          role="tablist"
          aria-label="Filter channel"
        >
          {(
            [
              { id: 'all', label: 'All stories' },
              { id: ChannelId.SHORT, label: 'Short' },
              { id: ChannelId.LONG, label: 'Long novels' },
            ] as Array<{ id: ChannelFilter; label: string }>
          ).map((item) => {
            const active = channelFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => {
                  haptics.tick();
                  onChannelFilter(item.id);
                }}
                className="m3-connected-item h-10 px-5 text-sm font-semibold whitespace-nowrap cursor-pointer"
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

        {/* Loading state with true M3 Expressive ContainedLoadingIndicator */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-28 gap-4">
            <ContainedLoadingIndicator size={76} label="Loading Golpokothon channels" />
            <p className="text-sm font-medium" style={{ color: 'var(--md-on-surface-variant)' }}>
              Fetching Bengali audio collections…
            </p>
          </div>
        )}

        {/* Error state */}
        {!isLoading && errorMessage && allPlaylists.length === 0 && (
          <div
            className="rounded-[32px] p-10 text-center max-w-lg mx-auto"
            style={{ backgroundColor: 'var(--md-surface-container-high)' }}
          >
            <h2 className="type-title-expressive text-xl">Couldn&apos;t reach YouTube</h2>
            <p
              className="text-sm mt-2 mb-6 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onRefresh();
              }}
              className="h-12 px-7 m3-morph-btn text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--md-primary)',
                color: 'var(--md-on-primary)',
              }}
            >
              Try again
            </button>
          </div>
        )}

        {/* Loaded Content */}
        {!isLoading && allPlaylists.length > 0 && (
          <>
            {/* Asymmetric Expressive Hero Showcase */}
            {!query.trim() && (heroEpisode || heroPlaylist) && (
              <section
                className="relative overflow-hidden rounded-[36px] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-[1.25fr_auto] gap-8 items-center"
                style={{
                  backgroundColor: 'var(--md-primary-container)',
                  color: 'var(--md-on-primary-container)',
                }}
              >
                <div className="space-y-4 min-w-0">
                  <p className="text-sm font-medium opacity-80">
                    {heroEpisode
                      ? 'Continue listening'
                      : `Featured · ${heroPlaylist!.channelLabel} · ${heroPlaylist!.count} stories`}
                  </p>

                  <h2 className="type-display-lg text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.12] line-clamp-2">
                    {heroEpisode ? displayTitle(heroEpisode.title) : heroPlaylist!.name}
                  </h2>

                  <p className="text-sm sm:text-base opacity-85 line-clamp-1">
                    {heroEpisode
                      ? `${storyByline(heroEpisode.title, heroEpisode.playlist, heroEpisode.channel)} · ${fmtTime(heroEpisode.durationSec * 1000)}`
                      : 'Time-synced Bengali stories ready to stream or save offline'}
                  </p>

                  {heroEpisode && (
                    <div className="max-w-md pt-1">
                      <WavyLinearProgress
                        fraction={
                          (heroEpisode.id === playingId
                            ? positionMs
                            : getSavedPosition(heroEpisode.id)) /
                          Math.max(1, heroEpisode.durationSec * 1000)
                        }
                        active={heroEpisode.id === playingId && isPlaying}
                        height={12}
                        color="var(--md-primary)"
                        trackColor="color-mix(in srgb, var(--md-on-primary-container) 18%, transparent)"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        if (heroEpisode) onPlayEpisodeId(heroEpisode.id);
                        else if (heroPlaylist) onOpenPlaylist(heroPlaylist);
                      }}
                      className="inline-flex items-center gap-2.5 h-14 px-8 m3-morph-btn text-base font-semibold cursor-pointer shadow-sm"
                      style={{
                        backgroundColor: 'var(--md-primary)',
                        color: 'var(--md-on-primary)',
                      }}
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>{heroEpisode ? 'Resume story' : 'Explore collection'}</span>
                    </button>
                  </div>
                </div>

                {/* Expressive morphing masked artwork */}
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    if (heroEpisode) onPlayEpisodeId(heroEpisode.id);
                    else if (heroPlaylist) onOpenPlaylist(heroPlaylist);
                  }}
                  aria-label="Open featured story"
                  className="mx-auto lg:mx-0 w-52 h-52 sm:w-64 sm:h-64 shrink-0 cursor-pointer transition-transform duration-500 hover:scale-[1.04] active:scale-[0.97]"
                >
                  <MorphArtworkFrame
                    variant="cookie"
                    animate={Boolean(heroEpisode && heroEpisode.id === playingId && isPlaying)}
                    className="w-full h-full drop-shadow-md"
                  >
                    <Thumb
                      src={heroEpisode ? heroEpisode.thumb : heroPlaylist!.thumb}
                      localObjectUrl={heroEpisode ? thumbUrls[heroEpisode.id] : undefined}
                      className="w-full h-full"
                      roundedClass="rounded-none"
                    />
                  </MorphArtworkFrame>
                </button>
              </section>
            )}

            {/* Multi-Browse Carousel: More Continue Listening */}
            {!query.trim() && carouselEpisodes.length > 0 && (
              <section className="space-y-4">
                <h2 className="type-title-expressive text-xl">Pick up where you left off</h2>
                <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x">
                  {carouselEpisodes.map((ep) => {
                    const saved = ep.id === playingId ? positionMs : getSavedPosition(ep.id);
                    const frac = saved / Math.max(1, ep.durationSec * 1000);
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onPlayEpisodeId(ep.id);
                        }}
                        className="snap-start shrink-0 w-72 sm:w-80 text-left rounded-[28px] p-4 m3-spring hover:scale-[1.015] active:scale-[0.98] cursor-pointer flex flex-col gap-3"
                        style={{
                          backgroundColor: 'var(--md-surface-container-high)',
                          color: 'var(--md-on-surface)',
                        }}
                      >
                        <div className="flex items-center gap-3.5">
                          <Thumb
                            src={ep.thumb}
                            localObjectUrl={thumbUrls[ep.id]}
                            className="w-20 aspect-video"
                            roundedClass="rounded-2xl"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm line-clamp-2 leading-snug">
                              {displayTitle(ep.title)}
                            </div>
                            <div
                              className="text-xs truncate mt-0.5 tabular-nums"
                              style={{ color: 'var(--md-on-surface-variant)' }}
                            >
                              {fmtTime(saved)} / {fmtTime(ep.durationSec * 1000)}
                            </div>
                          </div>
                        </div>
                        <WavyLinearProgress
                          fraction={frac}
                          active={ep.id === playingId && isPlaying}
                          height={8}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Editorial Collection Grid */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="type-title-expressive text-xl sm:text-2xl">
                  {query.trim()
                    ? `Results for “${query.trim()}”`
                    : channelFilter === ChannelId.LONG
                      ? 'Writers & long series'
                      : channelFilter === ChannelId.SHORT
                        ? 'Short story playlists'
                        : 'All playlists'}
                </h2>
                <span
                  className="text-xs sm:text-sm tabular-nums whitespace-nowrap shrink-0"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  {gridPlaylists.length} collections
                </span>
              </div>

              {gridPlaylists.length === 0 ? (
                <div
                  className="rounded-[28px] py-16 px-6 text-center"
                  style={{ backgroundColor: 'var(--md-surface-container-low)' }}
                >
                  <p className="text-sm" style={{ color: 'var(--md-on-surface-variant)' }}>
                    No collections matched your search.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {gridPlaylists.map((p, idx) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onOpenPlaylist(p);
                      }}
                      className="group text-left p-3.5 cursor-pointer m3-spring flex flex-col gap-3 hover:-translate-y-0.5 active:scale-[0.98]"
                      style={{
                        borderRadius: idx % 3 === 0 ? '32px' : '24px',
                        backgroundColor: 'var(--md-surface-container-low)',
                        color: 'var(--md-on-surface)',
                      }}
                    >
                      <div className="relative overflow-hidden rounded-[20px] group-hover:rounded-[28px] transition-all duration-300 aspect-video w-full">
                        <Thumb
                          src={p.thumb}
                          alt={p.name}
                          className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                          roundedClass="rounded-none"
                        />
                        <span
                          className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 m3-spring shadow-sm"
                          style={{
                            backgroundColor: 'var(--md-primary)',
                            color: 'var(--md-on-primary)',
                          }}
                          aria-hidden="true"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </span>
                      </div>

                      <div className="px-1 flex-1 flex flex-col justify-between gap-1">
                        <h3 className="type-title-expressive text-base leading-snug line-clamp-2">
                          {p.name}
                        </h3>
                        <p
                          className="text-xs tabular-nums"
                          style={{ color: 'var(--md-on-surface-variant)' }}
                        >
                          {p.channelLabel}
                          {p.count > 0 ? ` · ${p.count} stories` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
