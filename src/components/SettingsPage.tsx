import React, { useState } from 'react';
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import { APP_VERSION, UPDATE_REPO, type UpdateState } from '../data/models';
import { fmtMb } from '../data/api';
import { haptics } from '../utils/haptics';
import { GolpokothonMark } from './ExpressiveShapes';

export const SettingsPage: React.FC<{
  themeMode: number;
  setThemeMode: (m: number) => void;
  artworkColors: boolean;
  setArtworkColors: (on: boolean) => void;
  compact: boolean;
  setCompact: (on: boolean) => void;
  episodeCount: number;
  downloadsBytes: number;
  cacheBytes: number;
  updateState: UpdateState;
  onCheckUpdates: () => void;
  onViewUpdate: () => void;
  onDeleteAllDownloads: () => void;
  onClearCache: () => void;
}> = ({
  themeMode,
  setThemeMode,
  artworkColors,
  setArtworkColors,
  compact,
  setCompact,
  episodeCount,
  downloadsBytes,
  cacheBytes,
  updateState,
  onCheckUpdates,
  onViewUpdate,
  onDeleteAllDownloads,
  onClearCache,
}) => {
  const phoneMode = usePhoneMode();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className={`flex-1 overflow-y-auto ${phoneMode ? 'px-4 pt-3 pb-6' : 'px-4 sm:px-6 lg:px-10 pt-6 pb-10'} m3-view-enter`}>
      <div className="max-w-3xl mx-auto space-y-5">
        <header>
          <p className="text-xs font-medium mb-1" style={{ color: 'var(--md-primary)' }}>
            Preferences
          </p>
          <h1 className={`type-display-xl ${phoneMode ? 'text-3xl' : 'text-4xl sm:text-5xl'}`}>Settings</h1>
        </header>

        {/* Appearance Card */}
        <section
          className="rounded-[32px] p-6 space-y-5"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <h2 className="type-title-expressive text-lg" style={{ color: 'var(--md-primary)' }}>
            Appearance
          </h2>

          <div className="space-y-2.5">
            <div className="text-sm font-medium">Theme</div>
            <div
              className="inline-flex items-center gap-1 p-1 rounded-full"
              style={{ backgroundColor: 'var(--md-surface-container-high)' }}
            >
              {['System', 'Light', 'Dark'].map((label, i) => {
                const active = themeMode === i;
                return (
                  <button
                    key={label}
                    type="button"
                    data-active={active}
                    onClick={() => {
                      haptics.tick();
                      setThemeMode(i);
                    }}
                    className="m3-connected-item h-10 px-5 text-sm font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--md-primary)' : 'transparent',
                      color: active
                        ? 'var(--md-on-primary)'
                        : 'var(--md-on-surface-variant)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <div>
              <div className="text-sm font-medium">Dynamic artwork palette</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                Extracts Material 3 tonal colours from playing and browsed artwork.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={artworkColors}
              onClick={() => {
                haptics.toggle(!artworkColors);
                setArtworkColors(!artworkColors);
              }}
              className="relative w-14 h-8 rounded-full p-1 cursor-pointer m3-spring shrink-0"
              style={{
                backgroundColor: artworkColors
                  ? 'var(--md-primary)'
                  : 'var(--md-surface-container-highest)',
                border: artworkColors ? 'none' : '1px solid var(--md-outline)',
              }}
            >
              <span
                className="block rounded-full m3-spring"
                style={{
                  width: artworkColors ? 24 : 18,
                  height: artworkColors ? 24 : 18,
                  transform: artworkColors ? 'translateX(24px)' : 'translateX(2px) translateY(2px)',
                  backgroundColor: artworkColors
                    ? 'var(--md-on-primary)'
                    : 'var(--md-outline)',
                }}
              />
            </button>
          </div>
        </section>

        {/* Playback & Downloads Card */}
        <section
          className="rounded-[32px] p-6 space-y-4"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <h2 className="type-title-expressive text-lg" style={{ color: 'var(--md-primary)' }}>
            Audio quality
          </h2>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-full"
            style={{ backgroundColor: 'var(--md-surface-container-high)' }}
          >
            <button
              type="button"
              data-active={!compact}
              onClick={() => {
                haptics.tick();
                setCompact(false);
              }}
              className="m3-connected-item h-10 px-5 text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: !compact ? 'var(--md-primary)' : 'transparent',
                color: !compact ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
              }}
            >
              Best (~128 kbps)
            </button>
            <button
              type="button"
              data-active={compact}
              onClick={() => {
                haptics.tick();
                setCompact(true);
              }}
              className="m3-connected-item h-10 px-5 text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: compact ? 'var(--md-primary)' : 'transparent',
                color: compact ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
              }}
            >
              Compact (~70 kbps)
            </button>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
            {compact
              ? 'Opus around 70 kbps: roughly half the storage while staying crisp for speech.'
              : "YouTube's highest audio stream, about 128 kbps AAC (~1 MB per minute)."}
          </p>
        </section>

        {/* Storage Card */}
        <section
          className="rounded-[32px] p-6 space-y-5"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <h2 className="type-title-expressive text-lg" style={{ color: 'var(--md-primary)' }}>
            Storage
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-base font-medium tabular-nums">
                {fmtMb(downloadsBytes)} across {episodeCount} episodes
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                Saved offline in browser IndexedDB (audio, captions, thumbnail).
              </p>
            </div>
            <button
              type="button"
              disabled={episodeCount === 0}
              onClick={() => {
                haptics.tap();
                setConfirmDelete(true);
              }}
              className="inline-flex items-center gap-2 h-10 px-5 m3-morph-btn text-sm font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: 'var(--md-error-container)',
                color: 'var(--md-on-error-container)',
              }}
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete all</span>
            </button>
          </div>

          <div
            className="flex items-center justify-between gap-4 pt-4"
            style={{ borderTop: '1px solid color-mix(in srgb, var(--md-outline-variant) 50%, transparent)' }}
          >
            <div>
              <div className="text-sm font-medium tabular-nums">
                Browse cache · {fmtMb(cacheBytes)}
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                Cached playlists and artwork palette seeds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onClearCache();
              }}
              className="h-10 px-5 m3-morph-btn text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              Clear
            </button>
          </div>
        </section>

        {/* Updates Card */}
        <section
          className="rounded-[32px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <div className="flex items-center gap-4">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--md-primary-container)' }}
            >
              <GolpokothonMark
                className="w-8 h-8"
                bgColor="var(--md-primary)"
                barColor="var(--md-on-primary)"
              />
            </div>
            <div>
              <div className="font-semibold text-base tabular-nums">
                Golpokothon v{APP_VERSION}
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                {updateState.kind === 'checking'
                  ? 'Checking GitHub releases…'
                  : updateState.kind === 'upToDate'
                    ? 'You are on the latest release.'
                    : updateState.kind === 'available'
                      ? `Version ${updateState.info.version} is available.`
                      : updateState.kind === 'failed'
                        ? updateState.message
                        : `Releases tracked at ${UPDATE_REPO}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`https://github.com/${UPDATE_REPO}/releases`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-10 px-4 m3-morph-btn text-sm font-medium no-underline"
              style={{
                backgroundColor: 'var(--md-surface-container-high)',
                color: 'var(--md-on-surface)',
              }}
            >
              <span>Releases</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              disabled={updateState.kind === 'checking'}
              onClick={() => {
                haptics.tap();
                if (updateState.kind === 'available') onViewUpdate();
                else onCheckUpdates();
              }}
              className="inline-flex items-center gap-2 h-10 px-5 m3-morph-btn text-sm font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-primary)',
                color: 'var(--md-on-primary)',
              }}
            >
              <RefreshCw
                className={`w-4 h-4 ${updateState.kind === 'checking' ? 'm3-spin' : ''}`}
              />
              <span>{updateState.kind === 'available' ? 'View update' : 'Check'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Confirm delete dialog */}
      {confirmDelete && (
        <div
          className={`${phoneMode ? 'absolute' : 'fixed'} inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]`}
          onClick={() => setConfirmDelete(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-[32px] p-6 shadow-xl m3-pop-in"
            style={{
              backgroundColor: 'var(--md-surface-container-high)',
              color: 'var(--md-on-surface)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="type-title-expressive text-xl">Delete all downloads?</h3>
            <p
              className="text-sm mt-2.5 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              This removes all {episodeCount} saved episodes from browser storage. You can download
              them again anytime.
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-10 px-5 m3-morph-btn text-sm font-semibold cursor-pointer"
                style={{ color: 'var(--md-primary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onDeleteAllDownloads();
                  setConfirmDelete(false);
                }}
                className="h-10 px-5 m3-morph-btn text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-error-container)',
                  color: 'var(--md-on-error-container)',
                }}
              >
                Delete all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
