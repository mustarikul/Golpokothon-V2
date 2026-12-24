import {
  QuantizerCelebi,
  Score,
  argbFromHex,
  argbFromRgb,
  hexFromArgb,
  themeFromSourceColor,
} from '@material/material-color-utilities';
import type React from 'react';
import { prefs, thumbProxyUrl } from '../data/api-bridge';

const DEFAULT_SEED = argbFromHex('#3F4F9E');

export function buildM3CssVars(seedArgb: number, isDark: boolean): React.CSSProperties {
  const theme = themeFromSourceColor(seedArgb);
  const scheme = isDark ? theme.schemes.dark : theme.schemes.light;
  const n = theme.palettes.neutral;

  const surfaceDim = hexFromArgb(isDark ? n.tone(6) : n.tone(87));
  const surfaceContainerLow = hexFromArgb(isDark ? n.tone(10) : n.tone(96));
  const surfaceContainer = hexFromArgb(isDark ? n.tone(12) : n.tone(94));
  const surfaceContainerHigh = hexFromArgb(isDark ? n.tone(17) : n.tone(92));
  const surfaceContainerHighest = hexFromArgb(isDark ? n.tone(22) : n.tone(90));

  return {
    '--md-primary': hexFromArgb(scheme.primary),
    '--md-on-primary': hexFromArgb(scheme.onPrimary),
    '--md-primary-container': hexFromArgb(scheme.primaryContainer),
    '--md-on-primary-container': hexFromArgb(scheme.onPrimaryContainer),
    '--md-secondary': hexFromArgb(scheme.secondary),
    '--md-on-secondary': hexFromArgb(scheme.onSecondary),
    '--md-secondary-container': hexFromArgb(scheme.secondaryContainer),
    '--md-on-secondary-container': hexFromArgb(scheme.onSecondaryContainer),
    '--md-tertiary': hexFromArgb(scheme.tertiary),
    '--md-on-tertiary': hexFromArgb(scheme.onTertiary),
    '--md-tertiary-container': hexFromArgb(scheme.tertiaryContainer),
    '--md-on-tertiary-container': hexFromArgb(scheme.onTertiaryContainer),
    '--md-error': hexFromArgb(scheme.error),
    '--md-on-error': hexFromArgb(scheme.onError),
    '--md-error-container': hexFromArgb(scheme.errorContainer),
    '--md-on-error-container': hexFromArgb(scheme.onErrorContainer),
    '--md-surface': hexFromArgb(scheme.surface),
    '--md-on-surface': hexFromArgb(scheme.onSurface),
    '--md-on-surface-variant': hexFromArgb(scheme.onSurfaceVariant),
    '--md-surface-dim': surfaceDim,
    '--md-surface-container-low': surfaceContainerLow,
    '--md-surface-container': surfaceContainer,
    '--md-surface-container-high': surfaceContainerHigh,
    '--md-surface-container-highest': surfaceContainerHighest,
    '--md-outline': hexFromArgb(scheme.outline),
    '--md-outline-variant': hexFromArgb(scheme.outlineVariant),
    '--md-background': hexFromArgb(scheme.background),
    '--md-on-background': hexFromArgb(scheme.onBackground),
  } as React.CSSProperties;
}

export function defaultSeedArgb(): number {
  return DEFAULT_SEED;
}

const memCache = new Map<string, number | null>();

export async function extractSeedForArtwork(
  key: string,
  sourceUrl: string | null | undefined,
): Promise<number | null> {
  if (memCache.has(key)) return memCache.get(key) ?? null;
  const persisted = prefs.getSeed(key);
  if (persisted !== undefined) {
    memCache.set(key, persisted);
    return persisted;
  }
  if (!sourceUrl) return null;

  const proxied = thumbProxyUrl(sourceUrl);
  if (!proxied) return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = proxied;
    });

    const canvas = document.createElement('canvas');
    const size = 64;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    const pixels: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      pixels.push(argbFromRgb(data[i], data[i + 1], data[i + 2]));
    }
    if (pixels.length === 0) {
      memCache.set(key, null);
      prefs.setSeed(key, null);
      return null;
    }

    const quantized = QuantizerCelebi.quantize(pixels, 128);
    const ranked = Score.score(quantized);
    const seed = ranked[0] ?? null;
    memCache.set(key, seed);
    prefs.setSeed(key, seed);
    return seed;
  } catch {
    memCache.set(key, null);
    prefs.setSeed(key, null);
    return null;
  }
}

/** Opaque color mix between surface and onSurface (prevents Bengali conjunct double-draw artifacts). */
export function opaqueBlend(surfaceHex: string, onHex: string, weightOn: number): string {
  const parse = (hex: string) => {
    const c = hex.replace('#', '');
    return [
      Number.parseInt(c.slice(0, 2), 16),
      Number.parseInt(c.slice(2, 4), 16),
      Number.parseInt(c.slice(4, 6), 16),
    ];
  };
  try {
    const s = parse(surfaceHex);
    const o = parse(onHex);
    const r = Math.round(s[0] + (o[0] - s[0]) * weightOn);
    const g = Math.round(s[1] + (o[1] - s[1]) * weightOn);
    const b = Math.round(s[2] + (o[2] - s[2]) * weightOn);
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return onHex;
  }
}
