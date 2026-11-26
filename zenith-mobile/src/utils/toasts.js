// The rules for the small notifications at the bottom of the screen.

export const MAX_TOASTS = 3;

// An error stays longer, because people look away at a failure; a lost streak longest of all.
export const TOAST_DURATION_MS = {
  success:     4000,
  info:        4000,
  error:       6000,
  streak_lost: 6500,
};

let lastToastId = 0;

/**
 * A notification ready to show: with an id of its own (two added in the same millisecond must
 * still differ) and how long it stays.
 *
 * @param {{ type: string, message: string, detail?: string, value?: string }} notification
 */
export function makeToast(notification) {
  lastToastId += 1;
  const duration = TOAST_DURATION_MS[/** @type {keyof typeof TOAST_DURATION_MS} */ (notification.type)] ?? TOAST_DURATION_MS.info;
  return { ...notification, id: lastToastId, duration };
}

/**
 * The list with the new notification added and the oldest dropped beyond the most that fit.
 *
 * @template Toast
 * @param {Toast[]} list
 * @param {Toast} toast
 * @returns {Toast[]}
 */
export function withToast(list, toast) {
  return [...list, toast].slice(-MAX_TOASTS);
}

/** @param {number} days  the streak that just ended */
export function streakLostToast(days) {
  return {
    type:    "streak_lost",
    message: "Streak ended",
    detail:  `${days} ${days === 1 ? "day" : "days"} was solid. Come back whenever you're ready`,
  };
}
