import React from 'react';
import { Check, ChevronsRight, Download, Pause, Play, RefreshCw, Trash2 } from 'lucide-react';

export const CcBadge: React.FC<{ label?: string }> = ({ label = 'CC' }) => (
  <span
    className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none shrink-0"
    style={{
      backgroundColor: 'var(--md-tertiary-container)',
      color: 'var(--md-on-tertiary-container)',
    }}
  >
    {label}
  </span>
);

export const SizeLabel: React.FC<{ text: string }> = ({ text }) => (
  <span
    className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium tabular-nums whitespace-nowrap shrink-0"
    style={{
      backgroundColor: 'var(--md-primary-container)',
      color: 'var(--md-on-primary-container)',
    }}
  >
    {text}
  </span>
);

export const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
  <div className="flex items-center gap-2 px-1 pt-5 pb-2.5">
    <h2
      className="font-chunky text-base tracking-tight"
      style={{ color: 'var(--md-primary)' }}
    >
      {title}
    </h2>
    <ChevronsRight className="w-4 h-4 shrink-0" style={{ color: 'var(--md-primary)' }} aria-hidden="true" />
  </div>
);

export const DeleteChip: React.FC<{ onClick: (e: React.MouseEvent) => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    title="Delete download"
    aria-label="Delete download"
    className="inline-flex items-center justify-center h-9 w-11 rounded-full transition-transform active:scale-95 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
    style={{
      backgroundColor: 'var(--md-error-container)',
      color: 'var(--md-on-error-container)',
    }}
  >
    <Trash2 className="w-4 h-4" />
  </button>
);

export const DownloadAllButton: React.FC<{ onClick: () => void; disabled?: boolean }> = ({
  onClick,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
    style={{
      backgroundColor: 'var(--md-secondary-container)',
      color: 'var(--md-on-secondary-container)',
    }}
  >
    <Download className="w-4 h-4" />
    <span>Download All</span>
  </button>
);

/**
 * Port of Android's StateDisplayingToggleButton: split fill showing listening progress.
 * Left fraction uses primary accent; right fraction uses quiet tonal container.
 */
export const SplitPlayButton: React.FC<{
  fraction: number;
  active: boolean;
  playing: boolean;
  completed: boolean;
  hasError: boolean;
  label: string;
  onClick: (e: React.MouseEvent) => void;
}> = ({ fraction, active, playing, completed, hasError, label, onClick }) => {
  const shown = fraction === 0 || Number.isNaN(fraction) ? 0 : Math.max(0.03, Math.min(1, fraction));
  const pct = shown * 100;

  const icon = completed ? (
    <Check className="w-4 h-4 shrink-0" />
  ) : hasError ? (
    <RefreshCw className="w-4 h-4 shrink-0" />
  ) : active && playing ? (
    <Pause className="w-4 h-4 fill-current shrink-0" />
  ) : (
    <Play className="w-4 h-4 fill-current shrink-0" />
  );

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative inline-flex items-center h-10 rounded-full overflow-hidden whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ outlineColor: 'var(--md-primary)' }}
    >
      {/* Right/base layer */}
      <span
        className="inline-flex items-center gap-2 h-full px-5 text-sm font-medium tabular-nums"
        style={{
          backgroundColor: active ? 'var(--md-tertiary-container)' : 'var(--md-secondary-container)',
          color: active ? 'var(--md-on-tertiary-container)' : 'var(--md-on-secondary-container)',
        }}
      >
        {icon}
        <span>{label}</span>
      </span>

      {/* Left/filled progress overlay clipped strictly to progress % */}
      {pct > 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-0 inline-flex items-center gap-2 h-full px-5 text-sm font-medium tabular-nums pointer-events-none"
          style={{
            backgroundColor: 'var(--md-primary)',
            color: 'var(--md-on-primary)',
            clipPath: `inset(0 ${100 - pct}% 0 0)`,
          }}
        >
          {icon}
          <span>{label}</span>
        </span>
      )}
    </button>
  );
};

export const ErrorBox: React.FC<{ message: string; onRetry: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="flex flex-col items-center justify-center text-center px-6 py-20 max-w-md mx-auto">
    <h3 className="text-lg font-medium" style={{ color: 'var(--md-on-surface)' }}>
      Couldn&apos;t load
    </h3>
    <p className="text-sm mt-2 mb-5 leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
      {message}
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="h-11 px-6 rounded-full text-sm font-medium cursor-pointer transition-opacity hover:opacity-90 active:scale-[0.98]"
      style={{
        backgroundColor: 'var(--md-primary)',
        color: 'var(--md-on-primary)',
      }}
    >
      Try again
    </button>
  </div>
);
