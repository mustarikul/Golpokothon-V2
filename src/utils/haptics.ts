import { nativeBridge, type HapticKind } from './nativeBridge';

/**
 * Material 3 Expressive tactile feedback.
 * Dispatches real Android HapticFeedbackConstants / VibrationEffect primitives
 * inside the APK (ideal for Pixel 8a linear resonant actuator) and falls back to
 * the Web Vibration API on supporting browsers.
 */
function vibe(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on browsers/devices blocking vibration
  }
}

function trigger(kind: HapticKind, fallbackPattern: number | number[]): void {
  if (nativeBridge.haptic(kind)) return;
  vibe(fallbackPattern);
}

let lastDragAt = 0;

export const haptics = {
  /** Crisp micro-tick for segmented buttons, tabs, back gestures, and filter selections. */
  tick: () => trigger('tick', 6),
  /** Confident tap for primary actions and card presses. */
  tap: () => trigger('tap', 10),
  /** Expressive rising/falling toggle feel for play/pause and switches. */
  toggle: (on: boolean) => trigger(on ? 'toggleOn' : 'toggleOff', on ? [8, 18, 12] : 9),
  /** Soft confirmation when a download, completion, or refresh finishes. */
  confirm: () => trigger('confirm', [10, 26, 14]),
  /** Distinct double-pulse alert on error or destructive action. */
  warn: () => trigger('warn', [20, 30, 20]),
  /** Throttled detent tick while scrubbing sliders (M3 Expressive seek feel). */
  drag: () => {
    const now = Date.now();
    if (now - lastDragAt < 45) return;
    lastDragAt = now;
    trigger('drag', 3);
  },
  /** Stronger feedback for long-press / sheet opening. */
  longPress: () => trigger('longPress', 18),
};
