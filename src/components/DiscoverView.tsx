import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, RefreshCw, Search, X } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import { ChannelId } from '../data/channels';
import type { Episode, HistoryEntry, PlaylistStub } from '../data/models';
import { ytThumbUrl, type CatalogGroup, type CuratedCatalog } from '../data/catalog';
import { displayTitle, storyByline } from '../data/stories';
import { fmtTime, usableSaved } from '../data/api';
import { haptics } from '../utils/haptics';
import {
  ContainedLoadingIndicator,
  MorphArtworkFrame,
  WavyLinearProgress,
} from './ExpressiveShapes';
import { Thumb } from './Thumb';
import type { ExploreCategory } from './WritersView';

export type ChannelFilter = 'all' | ChannelId;

export interface TaggedPlaylist extends PlaylistStub {
  channel: ChannelId;
  channelLabel: string;
  catalogGroup?: CatalogGroup;
}

export const DiscoverView: React.FC<{
  greeting: string;
  catalog: CuratedCatalog | null;
  catalogLoading: boolean;
  channelFilter: ChannelFilter;
  onChannelFilter: (f: ChannelFilter) => void;
  refreshing: boolean;
  library: Episode[];
  history: HistoryEntry[];
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  getSavedPosition: (id: string) => number;
  getLastPlayed: (id: string) => number;
  isCompleted: (id: string) => boolean;
  onRefresh: () => void;
  onOpenGroup: (g: CatalogGroup) => void;
  onOpenExplore: (cat: ExploreCategory) => void;
  onPlayEpisodeId: (id: string) => void;
}> = ({
  greeting,
  catalog,
  catalogLoading,
  channelFilter,
  onChannelFilter,
  refreshing,
  library,
  history,
  thumbUrls,
  playingId,
  isPlaying,
  positionMs,
  getSavedPosition,
  getLastPlayed,
  isCompleted,
  onRefresh,
  onOpenGroup,
  onOpenExplore,
  onPlayEpisodeId,
}) => {
  const phoneMode = usePhoneMode();
  const [query, setQuery] = useState('');

  // Merge listening history (streamed + offline) with offline library so partially played episodes always appear.
  const inProgress = useMemo(() => {
    const map = new Map<string, HistoryEntry>();
    for (const h of history) {
      map.set(h.id, h);
    }
    for (const ep of library) {
      if (!map.has(ep.id)) {
        map.set(ep.id, {
          id: ep.id,
          title: ep.title,
          channel: ep.channel,
          playlist: ep.playlist,
          playlistUrl: ep.playlistUrl,
          durationSec: ep.durationSec,
          thumb: ep.thumb,
          positionMs: getSavedPosition(ep.id),
          completed: isCompleted(ep.id),
          lastPlayedAt: getLastPlayed(ep.id),
        });
      }
    }
    return Array.from(map.values())
      .filter((item) => {
        if (item.id === playingId) return true;
        if (isCompleted(item.id) || item.completed) return false;
        const saved = Math.max(getSavedPosition(item.id), item.positionMs || 0);
        return usableSaved(saved, item.durationSec) > 0;
      })
      .sort(
        (a, b) =>
          Math.max(getLastPlayed(b.id), b.lastPlayedAt || 0) -
          Math.max(getLastPlayed(a.id), a.lastPlayedAt || 0),
      );
  }, [history, library, playingId, getSavedPosition, getLastPlayed, isCompleted]);

  const filterByChannel = (g: CatalogGroup) => {
    if (channelFilter === ChannelId.SHORT) return g.shortCount > 0;
    if (channelFilter === ChannelId.LONG) return g.longCount > 0;
    return true;
  };

  const seriesShelf = useMemo(
    () => (catalog?.series || []).filter(filterByChannel),
    [catalog, channelFilter],
  );

  const genreShelf = useMemo(
    () => (catalog?.genres || []).filter(filterByChannel).slice(0, 10),
    [catalog, channelFilter],
  );

  const novelShelf = useMemo(
    () => (catalog?.novels || []).filter(filterByChannel),
    [catalog, channelFilter],
  );

  const topWriters = useMemo(() => {
    const ws = (catalog?.writers || []).filter(filterByChannel);
    return [...ws].sort((a, b) => b.count - a.count).slice(0, 16);
  }, [catalog, channelFilter]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !catalog) return [];
    const pool = [
      ...catalog.series,
      ...catalog.novels,
      ...catalog.genres,
      ...catalog.anthologies,
      ...catalog.writers,
    ];
    return pool
      .filter(
        (g) =>
          filterByChannel(g) &&
          (g.bn.toLowerCase().includes(q) ||
            g.en.toLowerCase().includes(q) ||
            (g.subtitle || '').toLowerCase().includes(q)),
      )
      .slice(0, 30);
  }, [catalog, query, channelFilter]);

  const heroEpisode = inProgress[0] ?? null;
  const heroGroup = !heroEpisode ? seriesShelf[0] ?? novelShelf[0] ?? topWriters[0] ?? null : null;
  // Cap "Pick up where you left off" carousel at max 5 episodes
  const carouselEpisodes = inProgress.slice(1, 6);

  return (
    <div
      className={`flex-1 overflow-y-auto ${
        phoneMode ? 'px-4 pt-3 pb-6' : 'px-4 sm:px-6 lg:px-10 pt-6 pb-8'
      } m3-view-enter`}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Expressive Masthead & Search */}
        <header
          className={`flex flex-col gap-3.5 ${
            phoneMode ? '' : 'lg:flex-row lg:items-end lg:justify-between'
          }`}
        >
          <div>
            <p className="text-xs font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
              {greeting}
            </p>
            <h1 className={`type-display-xl ${phoneMode ? 'text-[1.95rem]' : 'text-4xl sm:text-5xl lg:text-[3.25rem]'}`}>
              গল্পকথন Audio
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-2.5 h-11 px-4 rounded-full flex-1 ${
                phoneMode ? 'min-w-0' : 'sm:w-72 sm:flex-initial'
              }`}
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
                placeholder="Search writers, series, novels…"
                aria-label="Search catalog"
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
                  className="p-1 rounded-full cursor-pointer"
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
              aria-label="Sync live YouTube updates"
              title="Sync live YouTube updates"
              className="w-11 h-11 shrink-0 flex items-center justify-center cursor-pointer m3-morph-btn disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'm3-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Channel Switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
          role="tablist"
          aria-label="Filter channel"
        >
          {(
            [
              { id: 'all', label: 'All' },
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
                className={`m3-connected-item h-9 ${
                  phoneMode ? 'px-4 text-xs' : 'px-5 text-sm'
                } font-semibold whitespace-nowrap cursor-pointer`}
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

        {/* Loading */}
        {catalogLoading && !catalog && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <ContainedLoadingIndicator size={72} label="Loading catalog" />
            <p className="text-sm font-medium" style={{ color: 'var(--md-on-surface-variant)' }}>
              Preparing your Bengali story library…
            </p>
          </div>
        )}

        {/* Search Results View */}
        {catalog && query.trim() && (
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="type-title-expressive text-lg">
                Results for “{query.trim()}”
              </h2>
              <span
                className="text-xs tabular-nums"
                style={{ color: 'var(--md-on-surface-variant)' }}
              >
                {searchResults.length} found
              </span>
            </div>
            {searchResults.length === 0 ? (
              <div
                className="rounded-[24px] py-12 px-6 text-center text-sm"
                style={{
                  backgroundColor: 'var(--md-surface-container-low)',
                  color: 'var(--md-on-surface-variant)',
                }}
              >
                No writers, series, or novels matched your search.
              </div>
            ) : (
              <div
                className={`grid gap-2.5 ${
                  phoneMode ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {searchResults.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onOpenGroup(g);
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-[22px] text-left cursor-pointer m3-spring hover:scale-[1.01]"
                    style={{
                      backgroundColor: 'var(--md-surface-container-low)',
                      color: 'var(--md-on-surface)',
                    }}
                  >
                    <Thumb
                      src={ytThumbUrl(g.thumbId)}
                      className="w-16 aspect-video shrink-0"
                      roundedClass="rounded-xl"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">{g.bn}</div>
                      <div
                        className="text-[11px] truncate tabular-nums"
                        style={{ color: 'var(--md-on-surface-variant)' }}
                      >
                        {g.kind} · {g.count} stories
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Home Discover Shelves */}
        {catalog && !query.trim() && (
          <>
            {/* Hero Showcase */}
            {(heroEpisode || heroGroup) && (
              <section
                className={`relative overflow-hidden rounded-[32px] ${
                  phoneMode
                    ? 'p-5 flex flex-col gap-4'
                    : 'p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-[1.25fr_auto] gap-8 items-center'
                }`}
                style={{
                  backgroundColor: 'var(--md-primary-container)',
                  color: 'var(--md-on-primary-container)',
                }}
              >
                <div className="space-y-3 min-w-0">
                  <p className="text-xs font-semibold opacity-80">
                    {heroEpisode
                      ? 'Continue listening'
                      : `Featured series · ${heroGroup!.count} stories`}
                  </p>
                  <h2
                    className={`type-display-lg ${
                      phoneMode ? 'text-2xl' : 'text-3xl sm:text-4xl lg:text-[2.6rem]'
                    } leading-[1.12] line-clamp-2`}
                  >
                    {heroEpisode ? displayTitle(heroEpisode.title) : heroGroup!.bn}
                  </h2>
                  <p className="text-xs sm:text-sm opacity-85 line-clamp-1">
                    {heroEpisode
                      ? `${storyByline(heroEpisode.title, heroEpisode.playlist, heroEpisode.channel)} · ${fmtTime(heroEpisode.durationSec * 1000)}`
                      : `${heroGroup!.en}${heroGroup!.subtitle ? ` · ${heroGroup!.subtitle}` : ''}`}
                  </p>

                  {heroEpisode && (
                    <div className="max-w-md pt-0.5 space-y-1">
                      <WavyLinearProgress
                        fraction={
                          Math.max(
                            heroEpisode.id === playingId
                              ? positionMs
                              : Math.max(getSavedPosition(heroEpisode.id), heroEpisode.positionMs || 0),
                            0,
                          ) / Math.max(1, heroEpisode.durationSec * 1000)
                        }
                        active={heroEpisode.id === playingId && isPlaying}
                        height={14}
                        strokeWidth={5}
                        color="var(--md-primary)"
                        trackColor="color-mix(in srgb, var(--md-on-primary-container) 18%, transparent)"
                      />
                      <p className="text-[11px] font-medium opacity-75 tabular-nums">
                        {fmtTime(
                          heroEpisode.id === playingId
                            ? positionMs
                            : Math.max(getSavedPosition(heroEpisode.id), heroEpisode.positionMs || 0),
                        )}{' '}
                        of {fmtTime(heroEpisode.durationSec * 1000)} played
                      </p>
                    </div>
                  )}

                  <div className="pt-1 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        if (heroEpisode) onPlayEpisodeId(heroEpisode.id);
                        else if (heroGroup) onOpenGroup(heroGroup);
                      }}
                      className={`inline-flex items-center gap-2 ${
                        phoneMode ? 'h-11 px-5 text-sm' : 'h-13 px-7 text-base'
                      } m3-morph-btn font-semibold cursor-pointer shadow-sm`}
                      style={{
                        backgroundColor: 'var(--md-primary)',
                        color: 'var(--md-on-primary)',
                      }}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{heroEpisode ? 'Resume story' : 'Start listening'}</span>
                    </button>

                    {phoneMode && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          if (heroEpisode) onPlayEpisodeId(heroEpisode.id);
                          else if (heroGroup) onOpenGroup(heroGroup);
                        }}
                        aria-label="Open featured"
                        className="w-16 h-16 ml-auto shrink-0 cursor-pointer"
                      >
                        <MorphArtworkFrame variant="cookie" animate={false} className="w-full h-full drop-shadow-md">
                          <Thumb
                            src={heroEpisode ? heroEpisode.thumb : ytThumbUrl(heroGroup!.thumbId)}
                            localObjectUrl={heroEpisode ? thumbUrls[heroEpisode.id] : undefined}
                            className="w-full h-full"
                            roundedClass="rounded-none"
                          />
                        </MorphArtworkFrame>
                      </button>
                    )}
                  </div>
                </div>

                {!phoneMode && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      if (heroEpisode) onPlayEpisodeId(heroEpisode.id);
                      else if (heroGroup) onOpenGroup(heroGroup);
                    }}
                    aria-label="Open featured story"
                    className="mx-auto lg:mx-0 w-52 h-52 sm:w-64 sm:h-64 shrink-0 cursor-pointer transition-transform duration-500 hover:scale-[1.04]"
                  >
                    <MorphArtworkFrame
                      variant="cookie"
                      animate={Boolean(heroEpisode && heroEpisode.id === playingId && isPlaying)}
                      className="w-full h-full drop-shadow-md"
                    >
                      <Thumb
                        src={heroEpisode ? heroEpisode.thumb : ytThumbUrl(heroGroup!.thumbId)}
                        localObjectUrl={heroEpisode ? thumbUrls[heroEpisode.id] : undefined}
                        className="w-full h-full"
                        roundedClass="rounded-none"
                      />
                    </MorphArtworkFrame>
                  </button>
                )}
              </section>
            )}

            {/* Continue Listening Carousel */}
            {carouselEpisodes.length > 0 && (
              <section className="space-y-3">
                <h2 className="type-title-expressive text-lg">Pick up where you left off</h2>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
                  {carouselEpisodes.map((ep) => {
                    const saved =
                      ep.id === playingId
                        ? positionMs
                        : Math.max(getSavedPosition(ep.id), ep.positionMs || 0);
                    const frac = saved / Math.max(1, ep.durationSec * 1000);
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onPlayEpisodeId(ep.id);
                        }}
                        className="snap-start shrink-0 w-64 text-left rounded-[24px] p-3.5 m3-spring cursor-pointer flex flex-col gap-2.5"
                        style={{
                          backgroundColor: 'var(--md-surface-container-high)',
                          color: 'var(--md-on-surface)',
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <Thumb
                            src={ep.thumb}
                            localObjectUrl={thumbUrls[ep.id]}
                            className="w-16 aspect-video"
                            roundedClass="rounded-xl"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-xs line-clamp-2 leading-snug">
                              {displayTitle(ep.title)}
                            </div>
                            <div
                              className="text-[11px] truncate mt-0.5 tabular-nums"
                              style={{ color: 'var(--md-on-surface-variant)' }}
                            >
                              {fmtTime(saved)} / {fmtTime(ep.durationSec * 1000)}
                            </div>
                          </div>
                        </div>
                        <WavyLinearProgress
                          fraction={frac}
                          active={ep.id === playingId && isPlaying}
                          height={10}
                          strokeWidth={4.2}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Series & Iconic Characters Shelf */}
            {seriesShelf.length > 0 && (
              <ShelfSection
                title="Series & Characters"
                actionLabel="See all"
                onAction={() => onOpenExplore('series')}
                items={seriesShelf}
                phoneMode={phoneMode}
                onOpen={onOpenGroup}
              />
            )}

            {/* Browse by Genre Row */}
            {genreShelf.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="type-title-expressive text-lg">Genres</h2>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenExplore('genres');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--md-primary)' }}
                  >
                    <span>All genres</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {genreShelf.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onOpenGroup(g);
                      }}
                      className="shrink-0 h-11 px-4 rounded-2xl text-left flex items-center gap-2 cursor-pointer m3-morph-btn"
                      style={{
                        backgroundColor: 'var(--md-secondary-container)',
                        color: 'var(--md-on-secondary-container)',
                      }}
                    >
                      <span className="text-xs font-semibold whitespace-nowrap">{g.en}</span>
                      <span className="text-[11px] opacity-70 tabular-nums">{g.count}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Classic Novels Shelf */}
            {novelShelf.length > 0 && (
              <ShelfSection
                title="Classic Novels"
                actionLabel="See all"
                onAction={() => onOpenExplore('novels')}
                items={novelShelf}
                phoneMode={phoneMode}
                onOpen={onOpenGroup}
              />
            )}

            {/* Featured Writers Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="type-title-expressive text-lg">Top writers</h2>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    onOpenExplore('writers');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--md-primary)' }}
                >
                  <span>All {catalog.stats.writersCount}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                className={`grid gap-2.5 ${
                  phoneMode
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                }`}
              >
                {topWriters.map((w, idx) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onOpenGroup(w);
                    }}
                    className="group text-left p-2.5 cursor-pointer m3-spring flex flex-col gap-2 hover:-translate-y-0.5 active:scale-[0.98]"
                    style={{
                      borderRadius: idx % 3 === 0 ? '24px' : '20px',
                      backgroundColor: 'var(--md-surface-container-low)',
                      color: 'var(--md-on-surface)',
                    }}
                  >
                    <div className="overflow-hidden rounded-[14px] aspect-video w-full">
                      <Thumb
                        src={ytThumbUrl(w.thumbId)}
                        alt={w.bn}
                        className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                        roundedClass="rounded-none"
                      />
                    </div>
                    <div className="px-0.5">
                      <div className="type-title-expressive text-sm leading-snug line-clamp-1">
                        {w.bn}
                      </div>
                      <div
                        className="text-[11px] truncate tabular-nums"
                        style={{ color: 'var(--md-on-surface-variant)' }}
                      >
                        {w.count} stories
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

const ShelfSection: React.FC<{
  title: string;
  actionLabel: string;
  onAction: () => void;
  items: CatalogGroup[];
  phoneMode: boolean;
  onOpen: (g: CatalogGroup) => void;
}> = ({ title, actionLabel, onAction, items, phoneMode, onOpen }) => (
  <section className="space-y-3">
    <div className="flex items-center justify-between">
      <h2 className="type-title-expressive text-lg">{title}</h2>
      <button
        type="button"
        onClick={() => {
          haptics.tick();
          onAction();
        }}
        className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
        style={{ color: 'var(--md-primary)' }}
      >
        <span>{actionLabel}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
      {items.map((g) => (
        <button
          key={g.id}
          type="button"
          onClick={() => {
            haptics.tap();
            onOpen(g);
          }}
          className={`snap-start shrink-0 ${
            phoneMode ? 'w-44' : 'w-52'
          } text-left rounded-[22px] p-2.5 cursor-pointer m3-spring hover:-translate-y-0.5 active:scale-[0.98] flex flex-col gap-2`}
          style={{
            backgroundColor: 'var(--md-surface-container-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          <div className="overflow-hidden rounded-[14px] aspect-video w-full">
            <Thumb
              src={ytThumbUrl(g.thumbId)}
              alt={g.bn}
              className="w-full h-full"
              roundedClass="rounded-none"
            />
          </div>
          <div className="px-0.5">
            <div className="type-title-expressive text-sm leading-snug line-clamp-1">
              {g.bn}
            </div>
            <div
              className="text-[11px] truncate tabular-nums"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {g.subtitle ? `${g.subtitle} · ` : ''}
              {g.count} {g.count === 1 ? 'part' : 'parts'}
            </div>
          </div>
        </button>
      ))}
    </div>
  </section>
);
