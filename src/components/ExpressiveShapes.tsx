import React, { useEffect, useId, useRef, useState } from 'react';

/**
 * Generates polar-sampled smooth closed cubic Bezier paths for Material 3 Expressive shapes
 * (Clover, Scallop/Cookie, SoftBurst, Squircle, Arch, Pill) with equal point counts so
 * shapes can morph smoothly inside ContainedLoadingIndicator and artwork frames.
 */
const SAMPLES = 48;

function polarRadius(shape: string, theta: number): number {
  switch (shape) {
    case 'circle':
      return 0.84;
    case 'clover':
      return 0.72 + 0.19 * Math.cos(4 * theta);
    case 'burst':
      return 0.75 + 0.16 * Math.cos(6 * theta);
    case 'cookie':
      return 0.78 + 0.11 * Math.cos(8 * theta);
    case 'squircle': {
      const c = Math.abs(Math.cos(theta));
      const s = Math.abs(Math.sin(theta));
      const n = 4.2;
      return 0.84 / Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n);
    }
    case 'diamond': {
      const c = Math.abs(Math.cos(theta));
      const s = Math.abs(Math.sin(theta));
      return 0.86 / Math.pow(Math.pow(c, 1.5) + Math.pow(s, 1.5), 1 / 1.5);
    }
    case 'pentagon':
      return 0.78 + 0.1 * Math.cos(5 * theta - Math.PI / 2);
    case 'flower':
      return 0.72 + 0.18 * Math.cos(5 * theta);
    default:
      return 0.84;
  }
}

function shapeRadii(shape: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const theta = (i / SAMPLES) * Math.PI * 2;
    out.push(polarRadius(shape, theta));
  }
  return out;
}

const SHAPE_SEQUENCE = ['clover', 'squircle', 'burst', 'cookie', 'diamond', 'circle'] as const;
const SHAPE_TABLES = SHAPE_SEQUENCE.map(shapeRadii);

function radiiToSvgPath(radii: number[], cx = 50, cy = 50, scale = 46): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < radii.length; i++) {
    const theta = (i / radii.length) * Math.PI * 2;
    pts.push([cx + Math.cos(theta) * radii[i] * scale, cy + Math.sin(theta) * radii[i] * scale]);
  }
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const mx = ((curr[0] + next[0]) / 2).toFixed(2);
    const my = ((curr[1] + next[1]) / 2).toFixed(2);
    d += ` Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${mx} ${my}`;
  }
  return d + ' Z';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Signature Material 3 Expressive ContainedLoadingIndicator:
 * A softly contained tonal disk enclosing a rotating polygon that continuously morphs
 * through clover -> squircle -> burst -> cookie -> diamond -> circle.
 */
export const ContainedLoadingIndicator: React.FC<{
  size?: number;
  className?: string;
  label?: string;
}> = ({ size = 56, className = '', label = 'Loading' }) => {
  const pathRef = useRef<SVGPathElement | null>(null);
  const groupRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      pathRef.current?.setAttribute('d', radiiToSvgPath(SHAPE_TABLES[0], 50, 50, 40));
      return;
    }

    let raf = 0;
    const start = performance.now();
    const morphDur = 720;

    const frame = (now: number) => {
      const elapsed = now - start;
      const idx = Math.floor(elapsed / morphDur) % SHAPE_TABLES.length;
      const nextIdx = (idx + 1) % SHAPE_TABLES.length;
      const rawT = (elapsed % morphDur) / morphDur;
      const t = easeInOutCubic(rawT);

      const a = SHAPE_TABLES[idx];
      const b = SHAPE_TABLES[nextIdx];
      const blended = a.map((v, i) => v + (b[i] - v) * t);

      if (pathRef.current) {
        pathRef.current.setAttribute('d', radiiToSvgPath(blended, 50, 50, 40));
      }
      if (groupRef.current) {
        const angle = (elapsed * 0.085) % 360;
        groupRef.current.setAttribute('transform', `rotate(${angle.toFixed(1)} 50 50)`);
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      role="status"
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-full shadow-sm ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: 'var(--md-primary-container)',
        color: 'var(--md-on-primary-container)',
      }}
    >
      <svg viewBox="0 0 100 100" className="w-[74%] h-[74%]" aria-hidden="true">
        <g ref={groupRef}>
          <path
            ref={pathRef}
            d={radiiToSvgPath(SHAPE_TABLES[0], 50, 50, 40)}
            fill="var(--md-primary)"
          />
        </g>
      </svg>
    </div>
  );
};

/** Organic Material 3 Expressive artwork frame using smooth clipPath masking. */
export const MorphArtworkFrame: React.FC<{
  variant: 'clover' | 'cookie' | 'squircle' | 'burst' | 'circle' | 'pentagon';
  animate?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ variant, animate = false, className = '', children }) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `m3-shape-${uid}`;
  const pathRef = useRef<SVGPathElement | null>(null);
  const staticPath = radiiToSvgPath(shapeRadii(variant), 0.5, 0.5, 0.56);

  useEffect(() => {
    if (!animate) {
      pathRef.current?.setAttribute('d', staticPath);
      return;
    }
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      pathRef.current?.setAttribute('d', staticPath);
      return;
    }

    const fromR = shapeRadii(variant);
    const toR = shapeRadii(variant === 'cookie' ? 'squircle' : 'cookie');
    let raf = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const wave = (Math.sin(((now - start) / 4800) * Math.PI * 2) + 1) / 2;
      const t = easeInOutCubic(wave);
      const blended = fromR.map((v, i) => v + (toR[i] - v) * t);
      pathRef.current?.setAttribute('d', radiiToSvgPath(blended, 0.5, 0.5, 0.56));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [animate, staticPath, variant]);

  return (
    <div className={`relative ${className}`}>
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path ref={pathRef} d={staticPath} />
          </clipPath>
        </defs>
      </svg>
      <div className="w-full h-full overflow-hidden" style={{ clipPath: `url(#${clipId})` }}>
        {children}
      </div>
    </div>
  );
};

/**
 * Material 3 Expressive Wavy Linear Progress Indicator.
 * Uses a constant physical pixel wavelength measured via ResizeObserver so waves look
 * identical and un-stretched across all videos, durations, and progress percentages.
 */
const WAVE_LENGTH_PX = 28;

export const WavyLinearProgress: React.FC<{
  fraction: number;
  active?: boolean;
  height?: number;
  color?: string;
  trackColor?: string;
  className?: string;
}> = ({
  fraction,
  active = false,
  height = 10,
  color = 'var(--md-primary)',
  trackColor = 'var(--md-surface-container-highest)',
  className = '',
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [widthPx, setWidthPx] = useState(280);
  const pct = Math.max(0, Math.min(100, (Number.isNaN(fraction) ? 0 : fraction) * 100));
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidthPx(w);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (!active) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setPhase(((now - start) / 760) * Math.PI * 2);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const strokeWidth = Math.max(3, height * 0.34);
  const amp = active ? Math.min(3.5, Math.max(1.5, (height - strokeWidth) * 0.45)) : 0;
  const midY = height / 2;
  const step = 3;
  let d = '';
  for (let x = 0; x <= widthPx + step; x += step) {
    const px = Math.min(x, widthPx);
    const y = midY + Math.sin((px / WAVE_LENGTH_PX) * Math.PI * 2 - phase) * amp;
    d += x === 0 ? `M ${px.toFixed(1)} ${y.toFixed(2)}` : ` L ${px.toFixed(1)} ${y.toFixed(2)}`;
  }

  return (
    <div
      ref={outerRef}
      className={`relative w-full overflow-hidden flex items-center ${className}`}
      style={{ height }}
      aria-hidden="true"
    >
      <div
        className="w-full rounded-full"
        style={{ height: strokeWidth, backgroundColor: trackColor }}
      />
      {pct > 0 && (
        <div
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${pct}%` }}
        >
          <svg
            width={widthPx}
            height={height}
            viewBox={`0 0 ${widthPx} ${height}`}
            className="block max-w-none"
          >
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
};

/** Circular M3 Expressive progress ring (for downloads & sync). */
export const ExpressiveRing: React.FC<{
  progress?: number | null;
  size?: number;
  strokeWidth?: number;
  color?: string;
}> = ({ progress = null, size = 32, strokeWidth = 3.5, color = 'var(--md-primary)' }) => {
  const r = (size - strokeWidth - 2) / 2;
  const circ = 2 * Math.PI * r;
  const determinate = typeof progress === 'number' && !Number.isNaN(progress);
  const offset = determinate ? circ * (1 - Math.max(0, Math.min(1, progress))) : circ * 0.72;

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
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: determinate ? 'stroke-dashoffset 180ms linear' : undefined }}
      />
    </svg>
  );
};

/** Compact brand glyph for Golpokothon. */
export const GolpokothonMark: React.FC<{
  className?: string;
  bgColor?: string;
  barColor?: string;
}> = ({
  className = 'w-10 h-10',
  bgColor = 'var(--md-primary)',
  barColor = 'var(--md-on-primary)',
}) => (
  <svg viewBox="0 0 108 108" className={className} aria-hidden="true">
    <path
      fill={bgColor}
      d="M28,28h52a12,12 0 0 1 12,12v24a12,12 0 0 1 -12,12H52l-14,12v-12h-10a12,12 0 0 1 -12,-12V40a12,12 0 0 1 12,-12z"
    />
    <rect x="38" y="42" width="6" height="20" rx="3" fill={barColor} />
    <rect x="51" y="36" width="6" height="32" rx="3" fill={barColor} />
    <rect x="64" y="46" width="6" height="12" rx="3" fill={barColor} />
  </svg>
);
