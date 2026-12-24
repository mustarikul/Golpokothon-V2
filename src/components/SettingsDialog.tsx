import React, { useState } from 'react';
import { APP_VERSION, type UpdateState } from '../data/models';
import { fmtMb } from '../data/api';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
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
}

const FilterChip: React.FC<{ selected: boolean; label: string; onClick: () => void }> = ({
  selected,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="h-9 px-4 rounded-xl text-sm font-medium whitespace-nowrap cursor-pointer transition-colors"
    style={{
      backgroundColor: selected ? 'var(--md-secondary-container)' : 'transparent',
      color: selected ? 'var(--md-on-secondary-container)' : 'var(--md-on-surface-variant)',
      border: selected ? '1px solid transparent' : '1px solid var(--md-outline-variant)',
    }}
  >
    {label}
  </button>
);

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onClose,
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
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!open) return null;

  const updateAvailable = updateState.kind === 'available';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      {confirmDelete ? (
        <div
          className="w-full max-w-sm rounded-[28px] p-6 shadow-xl"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-xl font-medium">Delete all downloads?</h3>
          <p
            className="text-sm mt-3 leading-relaxed"
            style={{ color: 'var(--md-on-surface-variant)' }}
          >
            This removes all {episodeCount} downloaded episodes (audio and captions) from this
            browser. You can download them again later.
          </p>
          <div className="flex items-center justify-end gap-2 mt-6">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-10 px-4 rounded-full text-sm font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--md-primary)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteAllDownloads();
                setConfirmDelete(false);
              }}
              className="h-10 px-4 rounded-full text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--md-error-container)',
                color: 'var(--md-on-error-container)',
              }}
            >
              Delete all
            </button>
          </div>
        </div>
      ) : (
        <div
          className="w-full max-w-md max-h-[85vh] flex flex-col rounded-[28px] p-6 shadow-xl"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="text-2xl font-medium shrink-0">Settings</h2>

          <div className="overflow-y-auto flex-1 pr-1 mt-2">
            {/* Theme */}
            <h3
              className="font-chunky text-sm pt-4 pb-2"
              style={{ color: 'var(--md-primary)' }}
            >
              Theme
            </h3>
            <div className="flex flex-wrap gap-2">
              {['System', 'Light', 'Dark'].map((label, i) => (
                <FilterChip
                  key={label}
                  label={label}
                  selected={themeMode === i}
                  onClick={() => setThemeMode(i)}
                />
              ))}
            </div>

            {/* Colours */}
            <h3
              className="font-chunky text-sm pt-5 pb-2"
              style={{ color: 'var(--md-primary)' }}
            >
              Colours
            </h3>
            <div className="flex flex-wrap gap-2">
              <FilterChip
                label="System"
                selected={!artworkColors}
                onClick={() => setArtworkColors(false)}
              />
              <FilterChip
                label="Dynamic"
                selected={artworkColors}
                onClick={() => setArtworkColors(true)}
              />
            </div>
            <p
              className="text-xs mt-1.5 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {artworkColors
                ? "Colours follow the artwork of what's playing, and of the playlist you're browsing."
                : 'Colours use the default Golpokothon indigo palette everywhere.'}
            </p>

            {/* Audio quality */}
            <h3
              className="font-chunky text-sm pt-5 pb-2"
              style={{ color: 'var(--md-primary)' }}
            >
              Audio quality for new downloads
            </h3>
            <div className="flex flex-wrap gap-2">
              <FilterChip label="Best" selected={!compact} onClick={() => setCompact(false)} />
              <FilterChip label="Compact" selected={compact} onClick={() => setCompact(true)} />
            </div>
            <p
              className="text-xs mt-1.5 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {compact
                ? 'Opus around 70 kbps: roughly half the size, still clear for speech.'
                : "YouTube's highest audio quality, about 128 kbps AAC (roughly 1 MB per minute)."}
            </p>

            {/* App updates */}
            <h3
              className="font-chunky text-sm pt-5 pb-2"
              style={{ color: 'var(--md-primary)' }}
            >
              App updates
            </h3>
            <div className="text-base tabular-nums">Installed version: {APP_VERSION}</div>
            <p
              className="text-xs mt-1 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {updateState.kind === 'checking'
                ? 'Checking GitHub…'
                : updateState.kind === 'upToDate'
                  ? "You're on the latest version."
                  : updateState.kind === 'available'
                    ? `Version ${updateState.info.version} is available.`
                    : updateState.kind === 'failed'
                      ? updateState.message
                      : "Updates come from this app's GitHub releases."}
            </p>
            <button
              type="button"
              disabled={updateState.kind === 'checking'}
              onClick={updateAvailable ? onViewUpdate : onCheckUpdates}
              className="mt-2.5 h-10 px-5 rounded-full text-sm font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              {updateAvailable ? 'View update' : 'Check for updates'}
            </button>

            {/* Storage */}
            <h3
              className="font-chunky text-sm pt-5 pb-2"
              style={{ color: 'var(--md-primary)' }}
            >
              Storage
            </h3>
            <div className="text-base tabular-nums">
              Downloaded episodes: {fmtMb(downloadsBytes)}
            </div>
            <p
              className="text-xs mt-1 leading-relaxed"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {episodeCount} episodes. Audio only (plus captions and one small thumbnail each); no
              video is ever downloaded.
            </p>
            <button
              type="button"
              disabled={episodeCount === 0}
              onClick={() => setConfirmDelete(true)}
              className="mt-2.5 h-10 px-5 rounded-full text-sm font-medium cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: 'var(--md-secondary-container)',
                color: 'var(--md-on-secondary-container)',
              }}
            >
              Delete all downloads
            </button>

            <div className="flex items-center justify-between mt-4 pt-2">
              <span className="text-base tabular-nums">Browse cache: {fmtMb(cacheBytes)}</span>
              <button
                type="button"
                onClick={onClearCache}
                className="h-9 px-3 rounded-full text-sm font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--md-primary)' }}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-4 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-5 rounded-full text-sm font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--md-primary)' }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
