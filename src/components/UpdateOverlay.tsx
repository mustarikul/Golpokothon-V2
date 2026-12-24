import React, { useMemo } from 'react';
import { APP_VERSION, type ReleaseInfo } from '../data/models';
import { GolpokothonLogo } from './Icons';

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
  const lines = useMemo(() => (info ? notesToLines(info.notes) : []), [info]);

  if (!info) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-between px-6 py-10"
      style={{
        backgroundColor: 'var(--md-surface)',
        color: 'var(--md-on-surface)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Update available"
    >
      <div />

      <div className="flex flex-col items-center max-w-md w-full text-center">
        <div className="relative w-52 h-52 flex items-center justify-center">
          <svg viewBox="0 0 220 220" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <circle
              cx="110"
              cy="110"
              r="100"
              fill="none"
              stroke="var(--md-primary)"
              strokeWidth="4"
            />
          </svg>
          <div
            className="w-40 h-40 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: 'var(--md-primary-container)',
              color: 'var(--md-on-primary-container)',
            }}
          >
            <GolpokothonLogo
              className="w-28 h-28"
              bgColor="var(--md-on-primary-container)"
              barColor="var(--md-primary-container)"
            />
          </div>
        </div>

        <h2 className="font-display-expressive text-2xl sm:text-3xl mt-6">Update available</h2>
        <p className="text-base mt-1.5 tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
          Version {APP_VERSION} &rarr; {info.version} &middot; {mbText(info.sizeBytes)}
        </p>

        <div
          className="w-full mt-5 p-5 rounded-[28px] text-left"
          style={{ backgroundColor: 'var(--md-surface-container-high)' }}
        >
          <h3 className="font-chunky text-sm mb-2" style={{ color: 'var(--md-primary)' }}>
            What&apos;s new
          </h3>
          <div className="max-h-60 overflow-y-auto space-y-1.5 text-sm leading-relaxed">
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
          onClick={onDismiss}
          className="h-14 px-7 rounded-full text-sm font-medium cursor-pointer"
          style={{
            border: '1px solid var(--md-outline)',
            color: 'var(--md-primary)',
          }}
        >
          Later
        </button>
        <a
          href={info.pageUrl || info.apkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center h-14 px-7 rounded-full text-sm font-medium no-underline"
          style={{
            backgroundColor: 'var(--md-primary)',
            color: 'var(--md-on-primary)',
          }}
        >
          View release
        </a>
      </div>
    </div>
  );
};
