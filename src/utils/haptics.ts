/**
 * Subtle tactile feedback matching Material 3 Expressive haptics.
 * Uses the Web Vibration API on supporting touch devices and safely no-ops elsewhere.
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

export const haptics = {
  /** Crisp micro-tick for segmented buttons, tabs, and filter selections. */
  tick: () => vibe(6),
  /** Confident tap for primary actions and card presses. */
  tap: () => vibe(10),
  /** Toggle feel for play/pause and switches. */
  toggle: (on: boolean) => vibe(on ? [8, 18, 12] : 9),
  /** Soft confirmation when a download or refresh finishes. */
  confirm: () => vibe([10, 28, 14]),
  /** Gentle alert on error. */
  warn: () => vibe([20, 30, 20]),
};
