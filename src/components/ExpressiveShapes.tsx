import React, { useEffect, useId, useRef } from 'react';

/**
 * Generates polar-sampled smooth closed quadratic Bezier paths for Material 3 Expressive shapes
 * (Clover, Scallop/Cookie, SoftBurst, Squircle, Diamond, Circle) with equal point counts so
 * shapes can morph smoothly inside ContainedLoadingIndicator and artwork frames.
 */
const SAMPLES = 40;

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
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const mx = ((curr[0] + next[0]) / 2).toFixed(1);
    const my = ((curr[1] + next[1]) / 2).toFixed(1);
    d += ` Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${mx} ${my}`;
  }
  return d + ' Z';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Signature Material 3 Expressive ContainedLoadingIndicator:
 * Direct DOM SVG mutation (zero React re-renders per frame) for crisp 120Hz motion.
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
    const morphDur = 760;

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
        const angle = (elapsed * 0.08) % 360;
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
        willChange: 'transform',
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

/**
 * Organic Material 3 Expressive artwork frame using smooth clipPath masking.
 * Uses GPU CSS breathing/scale instead of heavy per-frame clipPath re-rasterization
 * so scrolling and player interactions stay locked at 120Hz on Pixel 8a.
 */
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
    pathRef.current?.setAttribute('d', staticPath);
  }, [staticPath]);

  return (
    <div
      className={`relative ${className}`}
      style={{
        transform: animate ? 'scale(1)' : 'scale(0.95)',
        transition: 'transform 420ms var(--m3-spring-spatial-bounce)',
        willChange: 'transform',
      }}
    >
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path ref={pathRef} d={staticPath} />
          </clipPath>
        </defs>
      </svg>
      <div
        className="w-full h-full overflow-hidden"
        style={{
          clipPath: `url(#${clipId})`,
          transition: 'clip-path 380ms var(--m3-spring-spatial)',
        }}
      >
        {children}
      </div>
    </div>
  );
};

/**
 * True Material 3 Expressive Wavy Linear Progress Indicator:
 * - Zero React re-renders per frame (direct SVG path DOM mutation for locked 120Hz).
 * - Calm, relaxed wave speed (2200ms per cycle).
 * - Constant physical pixel wavelength across all videos and durations.
 * - Strictly hides the inactive track behind the active wave with a clean M3 gap
 *   between active endpoint and remaining track + subtle end stop dot.
 */
const WAVE_LENGTH_PX = 34;
const WAVE_PERIOD_MS = 2200;

export const WavyLinearProgress: React.FC<{
  fraction: number;
  active?: boolean;
  height?: number;
  strokeWidth?: number;
  gapPx?: number;
  showStopDot?: boolean;
  color?: string;
  trackColor?: string;
  className?: string;
}> = ({
  fraction,
  active = false,
  height = 12,
  strokeWidth,
  gapPx = 6,
  showStopDot = true,
  color = 'var(--md-primary)',
  trackColor = 'var(--md-surface-container-highest)',
  className = '',
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const activePathRef = useRef<SVGPathElement | null>(null);
  const trackLineRef = useRef<SVGLineElement | null>(null);
  const stopDotRef = useRef<SVGCircleElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const clamped = Math.max(0, Math.min(1, Number.isNaN(fraction) ? 0 : fraction));
  const fracRef = useRef(clamped);
  const activeRef = useRef(active);
  const widthRef = useRef(280);
  const ampRef = useRef(active ? 1 : 0);
  const phaseRef = useRef(0);
  const lastFrameRef = useRef(0);

  const resolvedStroke = strokeWidth ?? Math.max(4, Math.min(6.5, height * 0.42));
  const maxAmp = Math.max(1.8, (height - resolvedStroke) * 0.48);

  fracRef.current = clamped;
  activeRef.current = active;

  const paintRef = useRef<() => void>(() => {});
  paintRef.current = () => {
    const w = Math.max(24, widthRef.current);
    const svg = svgRef.current;
    if (svg) {
      svg.setAttribute('viewBox', `0 0 ${w} ${height}`);
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(height));
    }

    const midY = height / 2;
    const endX = fracRef.current * w;
    const halfCap = resolvedStroke / 2;
    const effectiveGap = gapPx + resolvedStroke * 0.4;

    // 1. Active wavy segment (stops cleanly BEFORE the gap — no track behind it!)
    const activeEnd = Math.max(0, endX - (endX < w - 1 ? effectiveGap * 0.5 : halfCap));
    const amp = maxAmp * ampRef.current;

    if (activePathRef.current) {
      if (endX <= halfCap + 0.5) {
        activePathRef.current.setAttribute('d', '');
        activePathRef.current.setAttribute('opacity', '0');
      } else {
        const startX = halfCap;
        const stopX = Math.max(startX + 0.1, activeEnd);
        let d = '';
        if (amp < 0.08) {
          d = `M ${startX.toFixed(1)} ${midY.toFixed(1)} L ${stopX.toFixed(1)} ${midY.toFixed(1)}`;
        } else {
          const step = 3;
          for (let x = startX; x < stopX; x += step) {
            const y = midY + Math.sin((x / WAVE_LENGTH_PX) * Math.PI * 2 - phaseRef.current) * amp;
            d += x === startX ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
          }
          const lastY = midY + Math.sin((stopX / WAVE_LENGTH_PX) * Math.PI * 2 - phaseRef.current) * amp;
          d += ` L ${stopX.toFixed(1)} ${lastY.toFixed(1)}`;
        }
        activePathRef.current.setAttribute('d', d);
        activePathRef.current.setAttribute('opacity', '1');
      }
    }

    // 2. Inactive track segment (ONLY after the gap, never behind the active wave!)
    const trackStart = endX <= halfCap + 0.5 ? halfCap : Math.min(w - halfCap, endX + effectiveGap * 0.5);
    const trackEnd = w - halfCap;
    if (trackLineRef.current) {
      if (trackEnd - trackStart <= 1) {
        trackLineRef.current.setAttribute('opacity', '0');
      } else {
        trackLineRef.current.setAttribute('x1', trackStart.toFixed(1));
        trackLineRef.current.setAttribute('x2', trackEnd.toFixed(1));
        trackLineRef.current.setAttribute('y1', midY.toFixed(1));
        trackLineRef.current.setAttribute('y2', midY.toFixed(1));
        trackLineRef.current.setAttribute('opacity', '1');
      }
    }

    // 3. Signature M3 Expressive end stop dot
    if (stopDotRef.current) {
      if (showStopDot && endX < w - effectiveGap - halfCap) {
        stopDotRef.current.setAttribute('cx', (w - halfCap).toFixed(1));
        stopDotRef.current.setAttribute('cy', midY.toFixed(1));
        stopDotRef.current.setAttribute('r', Math.max(2, halfCap * 0.85).toFixed(1));
        stopDotRef.current.setAttribute('opacity', '1');
      } else {
        stopDotRef.current.setAttribute('opacity', '0');
      }
    }
  };

  // Measure outer width cleanly
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) {
        widthRef.current = w;
        paintRef.current();
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Repaint whenever fraction or active/style props change
  useEffect(() => {
    paintRef.current();
  }, [clamped, active, height, resolvedStroke, gapPx, showStopDot]);

  // Direct-DOM rAF loop ONLY when animating (zero React state churn!)
  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      ampRef.current = active ? 0.5 : 0;
      paintRef.current();
      return;
    }

    const targetAmp = active ? 1 : 0;
    if (!active && Math.abs(ampRef.current - targetAmp) < 0.01) {
      ampRef.current = 0;
      paintRef.current();
      return;
    }

    let raf = 0;
    lastFrameRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - lastFrameRef.current));
      lastFrameRef.current = now;

      // Smoothly ease wave amplitude in/out on play/pause
      const lerpFactor = 1 - Math.exp(-dt / 180);
      ampRef.current += (targetAmp - ampRef.current) * lerpFactor;

      if (activeRef.current) {
        phaseRef.current = (phaseRef.current + (dt / WAVE_PERIOD_MS) * Math.PI * 2) % (Math.PI * 2);
      }

      paintRef.current();

      if (activeRef.current || Math.abs(ampRef.current - targetAmp) > 0.01) {
        raf = requestAnimationFrame(step);
      } else {
        ampRef.current = targetAmp;
        paintRef.current();
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return (
    <div
      ref={outerRef}
      className={`relative w-full flex items-center ${className}`}
      style={{ height }}
      aria-hidden="true"
    >
      <svg
        ref={svgRef}
        width={widthRef.current}
        height={height}
        viewBox={`0 0 ${widthRef.current} ${height}`}
        className="block w-full overflow-visible"
      >
        <line
          ref={trackLineRef}
          x1="0"
          x2="0"
          y1={height / 2}
          y2={height / 2}
          stroke={trackColor}
          strokeWidth={resolvedStroke}
          strokeLinecap="round"
          opacity="0"
        />
        <circle
          ref={stopDotRef}
          cx="0"
          cy={height / 2}
          r={Math.max(2, resolvedStroke * 0.42)}
          fill={color}
          opacity="0"
        />
        <path
          ref={activePathRef}
          d=""
          fill="none"
          stroke={color}
          strokeWidth={resolvedStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0"
        />
      </svg>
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
