import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import {
  catalogGroupLabel,
  ytThumbUrl,
  type CatalogGroup,
  type CuratedCatalog,
} from '../data/catalog';
import { haptics } from '../utils/haptics';
import { ContainedLoadingIndicator } from './ExpressiveShapes';
import { Thumb } from './Thumb';

export type ExploreCategory = 'writers' | 'series' | 'genres' | 'novels';

const CATEGORY_TABS: Array<{ id: ExploreCategory; label: string }> = [
  { id: 'writers', label: 'Writers' },
  { id: 'series', label: 'Series' },
  { id: 'genres', label: 'Genres' },
  { id: 'novels', label: 'Novels' },
];

export const WritersView: React.FC<{
  catalog: CuratedCatalog | null;
  loading: boolean;
  initialCategory?: ExploreCategory;
  onOpenGroup: (g: CatalogGroup) => void;
}> = ({ catalog, loading, initialCategory = 'writers', onOpenGroup }) => {
  const phoneMode = usePhoneMode();
  const [category, setCategory] = useState<ExploreCategory>(initialCategory);
  const [query, setQuery] = useState('');

  const items: CatalogGroup[] = useMemo(() => {
    if (!catalog) return [];
    let base: CatalogGroup[];
    switch (category) {
      case 'writers':
        base = catalog.writers;
        break;
      case 'series':
        base = catalog.series;
        break;
      case 'genres':
        base = catalog.genres;
        break;
      case 'novels':
        base = [...catalog.novels, ...catalog.anthologies];
        break;
    }
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) =>
        g.bn.toLowerCase().includes(q) ||
        g.en.toLowerCase().includes(q) ||
        (g.subtitle || '').toLowerCase().includes(q),
    );
  }, [catalog, category, query]);

  const groupedWriters = useMemo(() => {
    if (category !== 'writers') return null;
    const map = new Map<string, CatalogGroup[]>();
    for (const w of items) {
      const basis = (w.en || w.bn).trim();
      const first = [...basis][0] || '#';
      const key = /[a-z]/i.test(first) ? first.toUpperCase() : first;
      const list = map.get(key) || [];
      list.push(w);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [category, items]);

  const counts = catalog
    ? {
        writers: catalog.writers.length,
        series: catalog.series.length,
        genres: catalog.genres.length,
        novels: catalog.novels.length + catalog.anthologies.length,
      }
    : null;

  return (
    <div
      className={`flex-1 overflow-y-auto ${
        phoneMode ? 'px-4 pt-3 pb-6' : 'px-4 sm:px-6 lg:px-10 pt-6 pb-8'
      } m3-view-enter`}
    >
      <div className="max-w-6xl mx-auto space-y-5">
        <header
          className={`flex flex-col gap-3.5 ${
            phoneMode ? '' : 'sm:flex-row sm:items-end sm:justify-between'
          }`}
        >
          <div>
            <p className="text-xs font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
              {catalog ? `${catalog.stats.totalVideos.toLocaleString()} curated stories` : 'Catalog'}
            </p>
            <h1 className={`type-display-xl ${phoneMode ? 'text-3xl' : 'text-4xl sm:text-5xl'}`}>
              Explore
            </h1>
          </div>

          <div
            className={`flex items-center gap-2.5 h-11 px-4 rounded-full ${
              phoneMode ? 'w-full' : 'w-full sm:w-72'
            }`}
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
              placeholder={
                category === 'writers'
                  ? 'Find an author…'
                  : category === 'series'
                    ? 'Search Himu, Misir Ali, Sherlock…'
                    : category === 'genres'
                      ? 'Search genre…'
                      : 'Search novel or list…'
              }
              aria-label="Filter catalog"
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

        {/* Expressive Connected Category Switcher */}
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-full"
            style={{ backgroundColor: 'var(--md-surface-container-low)' }}
            role="tablist"
            aria-label="Browse category"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  onClick={() => {
                    haptics.tick();
                    setCategory(tab.id);
                    setQuery('');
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
                  {tab.label}
                  {counts ? ` (${counts[tab.id]})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtitle clarifying separation of non-writer playlists */}
        <p
          className="text-xs leading-relaxed"
          style={{ color: 'var(--md-on-surface-variant)' }}
        >
          {category === 'writers'
            ? 'Verified authors merged across both channels — series, genres, and novels live in their own tabs.'
            : category === 'series'
              ? 'Iconic characters and multi-book trilogies grouped cleanly for sequential listening.'
              : category === 'genres'
                ? 'Cross-author themes curated from playlists and story metadata.'
                : 'Complete classic novels and curated anthology collections.'}
        </p>

        {loading && !catalog ? (
          <div className="flex justify-center py-24">
            <ContainedLoadingIndicator size={68} label="Loading catalog" />
          </div>
        ) : items.length === 0 ? (
          <div
            className="rounded-[28px] py-16 text-center text-sm"
            style={{
              backgroundColor: 'var(--md-surface-container-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            Nothing matched “{query.trim()}”.
          </div>
        ) : category === 'writers' && groupedWriters ? (
          <div className="space-y-6">
            {groupedWriters.map(([letter, list]) => (
              <section key={letter} className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-9 h-9 rounded-2xl inline-flex items-center justify-center type-title-expressive text-base"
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
                    {list.length} {list.length === 1 ? 'author' : 'authors'}
                  </span>
                </div>

                <div
                  className={`grid gap-2.5 ${
                    phoneMode ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {list.map((g) => (
                    <GroupRowCard key={g.id} group={g} onOpen={() => onOpenGroup(g)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div
            className={`grid gap-3 ${
              phoneMode
                ? 'grid-cols-2'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
            }`}
          >
            {items.map((g, idx) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenGroup(g);
                }}
                className="group text-left p-2.5 cursor-pointer m3-spring flex flex-col gap-2.5 hover:-translate-y-0.5 active:scale-[0.98]"
                style={{
                  borderRadius: idx % 3 === 0 ? '26px' : '20px',
                  backgroundColor: 'var(--md-surface-container-low)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <div className="relative overflow-hidden rounded-[16px] aspect-video w-full">
                  <Thumb
                    src={ytThumbUrl(g.thumbId)}
                    alt={g.bn}
                    className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                    roundedClass="rounded-none"
                  />
                </div>
                <div className="px-0.5 flex-1 flex flex-col justify-between gap-0.5">
                  <h3 className="type-title-expressive text-sm leading-snug line-clamp-2">
                    {g.bn}
                  </h3>
                  <p
                    className="text-[11px] truncate tabular-nums"
                    style={{ color: 'var(--md-on-surface-variant)' }}
                  >
                    {g.en && g.en !== g.bn ? `${g.en} · ` : ''}
                    {g.count} {g.count === 1 ? 'story' : 'stories'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const GroupRowCard: React.FC<{
  group: CatalogGroup;
  onOpen: () => void;
}> = ({ group, onOpen }) => (
  <button
    type="button"
    onClick={() => {
      haptics.tap();
      onOpen();
    }}
    className="group flex items-center gap-3 p-2.5 rounded-[22px] text-left cursor-pointer m3-spring hover:scale-[1.01] active:scale-[0.98]"
    style={{
      backgroundColor: 'var(--md-surface-container-low)',
      color: 'var(--md-on-surface)',
    }}
  >
    <Thumb
      src={ytThumbUrl(group.thumbId)}
      className="w-14 h-14 shrink-0"
      roundedClass="rounded-2xl"
    />
    <div className="flex-1 min-w-0">
      <div className="font-semibold text-sm line-clamp-1 leading-snug">{group.bn}</div>
      {group.en && group.en !== group.bn && (
        <div
          className="text-[11px] truncate"
          style={{ color: 'var(--md-on-surface-variant)' }}
        >
          {group.en}
        </div>
      )}
      <div
        className="text-[11px] mt-0.5 tabular-nums"
        style={{ color: 'var(--md-on-surface-variant)' }}
      >
        {catalogGroupLabel(group)} · {group.count}{' '}
        {group.count === 1 ? 'story' : 'stories'}
      </div>
    </div>
    <ArrowRight
      className="w-4 h-4 shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
      aria-hidden="true"
    />
  </button>
);
