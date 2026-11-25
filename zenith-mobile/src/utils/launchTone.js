// How full of white the launch screen's T is while the app wakes: 0 is all gray, 1 all white.
// It fills from the bottom up.
//
// The level is a mood, not real progress: nothing in the app knows how long a launch will take.
// It rises on a fixed curve, stops with the top of the T still gray, and fills completely only on
// the real ready event, so it never shows a finished state it has not earned.

// The bar of the T starts at 0.66 of its height, so this holds partway up the bar.
export const LAUNCH_TONE_CEILING = 0.8;
export const LAUNCH_RAMP_MS      = 2400;
export const LAUNCH_SLOW_AFTER_MS = 8000;
export const LAUNCH_FINISH_MS    = 220;

// The hand-off, when the app is ready: the T fills to the top, the glow flares once, and then the
// whole launch layer dissolves into the real sky. The dissolve waits for the fill, so the full
// white T is actually seen. The app is touchable underneath from the first instant.
export const LAUNCH_FADE_DELAY_MS = 260;
export const LAUNCH_FADE_MS       = 320;
export const LAUNCH_FLARE_MS      = 180;
export const LAUNCH_FLARE_DELAY_MS = 140;
export const LAUNCH_FLARE_SCALE   = 1.5;
export const LAUNCH_VEIL_MS       = 600;
export const LAUNCH_VEIL_REDUCED_MS = 150;

// A launch screen up for less than this is gone before anyone could read it, so it just leaves.
export const LAUNCH_VEIL_MIN_VISIBLE_MS = 300;

// What the T shows for someone with Reduce Motion on while the app loads: still, and clearly working.
export const LAUNCH_REDUCED_MOTION_TONE = 0.35;

/**
 * The tone `ms` milliseconds after the ramp started: an ease-out cubic up to the ceiling,
 * so a one second launch already shows real movement and the curve flattens as it nears the hold.
 *
 * @param {number} ms
 */
export function launchTone(ms) {
  const share = Math.min(1, Math.max(0, ms / LAUNCH_RAMP_MS));
  return LAUNCH_TONE_CEILING * (1 - Math.pow(1 - share, 3));
}

/**
 * How long the launch screen stays over the app after it is ready, in milliseconds, or 0 when it
 * should simply leave. With Reduce Motion the T is already white and the layer only melts for 150 ms.
 *
 * @param {{ visibleMs: number, reduceMotion: boolean }} input
 */
export function launchHandoffMs({ visibleMs, reduceMotion }) {
  if (visibleMs < LAUNCH_VEIL_MIN_VISIBLE_MS) return 0;
  return reduceMotion ? LAUNCH_VEIL_REDUCED_MS : LAUNCH_VEIL_MS;
}
