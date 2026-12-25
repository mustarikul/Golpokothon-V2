import React, { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { usePhoneMode } from '../context/PhoneContext';
import { APP_VERSION, UPDATE_REPO, type ReleaseInfo } from '../data/models';
import { haptics } from '../utils/haptics';
import { GolpokothonMark, MorphArtworkFrame } from './ExpressiveShapes';

function mbText(bytes: number): string {
  return bytes > 0 ? `${Math.round(bytes / 1_000_000)} MB` : '—';
}

function notesToLines(md: string): string[] {
  return md
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.toLowerCase().startsWith('**full changelog**'))
    .map((line) =>
      line
        .replace(/^[#\s]+/, '')
        .replace(/^[-*]\s+/, '•  ')
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'),
    )
    .filter((line) => line.length > 0);
}

export const UpdateOverlay: React.FC<{
  info: ReleaseInfo | null;
  onDismiss: () => void;
}> = ({ info, onDismiss }) => {
  const phoneMode = usePhoneMode();
  const lines = useMemo(() => (info ? notesToLines(info.notes) : []), [info]);

  if (!info) return null;

  return (
    <div
      className={`${phoneMode ? 'absolute' : 'fixed'} inset-0 z-[60] flex flex-col items-center justify-between px-6 py-8 m3-sheet-enter`}
      style={{
        backgroundColor: 'var(--md-surface)',
        color: 'var(--md-on-surface)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Update available"
    >
      <div />

      <div className="flex flex-col items-center max-w-md w-full text-center m3-pop-in">
        <div className="w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
          <MorphArtworkFrame variant="cookie" animate className="w-full h-full drop-shadow-md">
            <div
              className="w-full h-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--md-primary-container)',
                color: 'var(--md-on-primary-container)',
              }}
            >
              <GolpokothonMark
                className="w-24 h-24 sm:w-28 sm:h-28"
                bgColor="var(--md-primary)"
                barColor="var(--md-on-primary)"
              />
            </div>
          </MorphArtworkFrame>
        </div>

        <h2 className="type-display-lg text-3xl sm:text-4xl mt-6">Update available</h2>
        <p
          className="text-sm sm:text-base mt-2 tabular-nums"
          style={{ color: 'var(--md-on-surface-variant)' }}
        >
          v{APP_VERSION} &rarr; v{info.version} &middot; {mbText(info.sizeBytes)}
        </p>
        <p className="text-xs mt-1 opacity-70">{UPDATE_REPO}</p>

        <div
          className="w-full mt-6 p-5 rounded-[30px] text-left"
          style={{ backgroundColor: 'var(--md-surface-container-low)' }}
        >
          <h3 className="type-title-expressive text-sm mb-2.5" style={{ color: 'var(--md-primary)' }}>
            What&apos;s new
          </h3>
          <div className="max-h-56 overflow-y-auto space-y-1.5 text-sm leading-relaxed">
            {lines.length === 0 ? (
              <p>Improvements and fixes.</p>
            ) : (
              lines.map((l, i) => <p key={i}>{l}</p>)
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-8">
        <button
          type="button"
          onClick={() => {
            haptics.tick();
            onDismiss();
          }}
          className="h-14 px-7 m3-morph-btn text-sm font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--md-surface-container-high)',
            color: 'var(--md-on-surface)',
          }}
        >
          Later
        </button>
        <a
          href={info.pageUrl || info.apkUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => haptics.tap()}
          className="inline-flex items-center justify-center gap-2 h-14 px-8 m3-morph-btn text-sm font-semibold no-underline"
          style={{
            backgroundColor: 'var(--md-primary)',
            color: 'var(--md-on-primary)',
          }}
        >
          <span>View release</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
};
