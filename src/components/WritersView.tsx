import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { ChannelId } from '../data/channels';
import { sortedByName } from '../data/stories';
import { haptics } from '../utils/haptics';
import type { TaggedPlaylist } from './DiscoverView';
import { ContainedLoadingIndicator } from './ExpressiveShapes';
import { Thumb } from './Thumb';

export const WritersView: React.FC<{
  playlists: TaggedPlaylist[];
  loading: boolean;
  onOpenPlaylist: (p: TaggedPlaylist) => void;
}> = ({ playlists, loading, onOpenPlaylist }) => {
  const [query, setQuery] = useState('');
  const [channel, setChannel] = useState<'all' | ChannelId>('all');

  const filtered = useMemo(() => {
    const base = channel === 'all' ? playlists : playlists.filter((p) => p.channel === channel);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => p.name.toLowerCase().includes(q));
  }, [playlists, channel, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, TaggedPlaylist[]>();
    for (const p of sortedByName(filtered, (item) => item.name)) {
      const first = [...p.name.trim()][0] || '#';
      const key = /[a-z]/i.test(first) ? first.toUpperCase() : first;
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 pt-6 pb-8 m3-view-enter">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
              Directory
            </p>
            <h1 className="type-display-xl text-4xl sm:text-5xl">Writers &amp; Series</h1>
          </div>

          <div
            className="flex items-center gap-2.5 h-12 px-4 rounded-full w-full sm:w-72"
            style={{ backgroundColor: 'var(--md-surface-container-high)' }}
          >
            <Search
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--md-on-surface-variant)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find an author…"
              aria-label="Filter authors"
              className="bg-transparent border-0 outline-none flex-1 min-w-0 text-sm"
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
        </header>

        {/* Connected channel filter */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          {(
            [
              { id: 'all', label: `All (${playlists.length})` },
              {
                id: ChannelId.SHORT,
                label: `Short (${playlists.filter((p) => p.channel === ChannelId.SHORT).length})`,
              },
              {
                id: ChannelId.LONG,
                label: `Long (${playlists.filter((p) => p.channel === ChannelId.LONG).length})`,
              },
            ] as Array<{ id: 'all' | ChannelId; label: string }>
          ).map((tab) => {
            const active = channel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-active={active}
                onClick={() => {
                  haptics.tick();
                  setChannel(tab.id);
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
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading && playlists.length === 0 ? (
          <div className="flex justify-center py-24">
            <ContainedLoadingIndicator size={68} label="Loading directory" />
          </div>
        ) : grouped.length === 0 ? (
          <div
            className="rounded-[28px] py-16 text-center text-sm"
            style={{
              backgroundColor: 'var(--md-surface-container-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            No writers found matching your filter.
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([letter, list]) => (
              <section key={letter} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-2xl inline-flex items-center justify-center type-title-expressive text-lg"
                    style={{
                      backgroundColor: 'var(--md-tertiary-container)',
                      color: 'var(--md-on-tertiary-container)',
                    }}
                  >
                    {letter}
                  </span>
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: 'var(--md-on-surface-variant)' }}
                  >
                    {list.length} {list.length === 1 ? 'collection' : 'collections'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onOpenPlaylist(p);
                      }}
                      className="group flex items-center gap-3.5 p-3 rounded-[24px] text-left cursor-pointer m3-spring hover:scale-[1.01] active:scale-[0.98]"
                      style={{
                        backgroundColor: 'var(--md-surface-container-low)',
                        color: 'var(--md-on-surface)',
                      }}
                    >
                      <Thumb
                        src={p.thumb}
                        className="w-16 h-16 shrink-0"
                        roundedClass="rounded-2xl"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm line-clamp-2 leading-snug">
                          {p.name}
                        </div>
                        <div
                          className="text-xs mt-0.5 tabular-nums"
                          style={{ color: 'var(--md-on-surface-variant)' }}
                        >
                          {p.channelLabel}
                          {p.count > 0 ? ` · ${p.count} stories` : ''}
                        </div>
                      </div>
                      <ArrowRight
                        className="w-4 h-4 shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
