import React from 'react';

/** Exact vector logo from app/src/main/res/drawable/ic_fg.xml: speech bubble with sound bars. */
export const GolpokothonLogo: React.FC<{ className?: string; bgColor?: string; barColor?: string }> = ({
  className = 'w-16 h-16',
  bgColor = 'currentColor',
  barColor = 'var(--md-primary-container)',
}) => (
  <svg viewBox="0 0 108 108" className={className} aria-hidden="true">
    <path
      fill={bgColor}
      d="M30,34h48a6,6 0 0 1 6,6v26a6,6 0 0 1 -6,6H52l-12,10v-10h-10a6,6 0 0 1 -6,-6V40a6,6 0 0 1 6,-6z"
    />
    <path fill={barColor} d="M42,44h4v18h-4z" />
    <path fill={barColor} d="M52,48h4v10h-4z" />
    <path fill={barColor} d="M62,42h4v22h-4z" />
  </svg>
);

/** Material 3 Expressive wavy progress indicator line (used in MiniPlayer). */
export const WavyProgressLine: React.FC<{ fraction: number; playing: boolean }> = ({
  fraction,
  playing,
}) => {
  const pct = Math.max(0, Math.min(100, fraction * 100));
  return (
    <div className="relative h-2.5 w-full overflow-hidden flex items-center" aria-hidden="true">
      {/* Unfilled track */}
      <div
        className="w-full h-[3px] rounded-full"
        style={{ backgroundColor: 'var(--md-surface-container-highest)' }}
      />
      {/* Active wavy or flat segment clipped to progress percentage */}
      <div
        className="absolute inset-y-0 left-0 overflow-hidden flex items-center"
        style={{ width: `${pct}%` }}
      >
        {playing ? (
          <svg
            className="h-2.5 w-[200%] max-w-none shrink-0 wavy-animate"
            viewBox="0 0 240 10"
            preserveAspectRatio="none"
          >
            <path
              d="M0 5 Q 6 1, 12 5 T 24 5 T 36 5 T 48 5 T 60 5 T 72 5 T 84 5 T 96 5 T 108 5 T 120 5 T 132 5 T 144 5 T 156 5 T 168 5 T 180 5 T 192 5 T 204 5 T 216 5 T 228 5 T 240 5"
              fill="none"
              stroke="var(--md-secondary)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <div
            className="w-full h-[3px] rounded-full"
            style={{ backgroundColor: 'var(--md-secondary)' }}
          />
        )}
      </div>
    </div>
  );
};

/** Circular progress ring for downloads & buffering. */
export const WavySpinner: React.FC<{ progress?: number | null; size?: number }> = ({
  progress = null,
  size = 32,
}) => {
  const r = (size - 5) / 2;
  const circ = 2 * Math.PI * r;
  const determinate = typeof progress === 'number' && !Number.isNaN(progress);
  const dashOffset = determinate ? circ * (1 - Math.max(0, Math.min(1, progress))) : circ * 0.72;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={determinate ? '' : 'm3-spin'}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--md-surface-container-highest)"
        strokeWidth="3.2"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--md-primary)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: determinate ? 'stroke-dashoffset 180ms linear' : undefined }}
      />
    </svg>
  );
};

/** Contained loading indicator matching Material 3 Expressive loading screens. */
export const ContainedLoader: React.FC<{ size?: number }> = ({ size = 56 }) => (
  <div
    className="flex items-center justify-center rounded-full shadow-sm"
    style={{
      width: size,
      height: size,
      backgroundColor: 'var(--md-primary-container)',
      color: 'var(--md-on-primary-container)',
    }}
    role="status"
    aria-label="Loading"
  >
    <WavySpinner size={Math.round(size * 0.56)} />
  </div>
);
