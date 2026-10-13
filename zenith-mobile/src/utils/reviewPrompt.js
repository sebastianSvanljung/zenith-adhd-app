import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";

// Apple's own review sheet, shown in-app via SKStoreReviewController. The OS
// itself throttles how often this can actually appear (roughly 3 times a
// year per user) no matter how often this is called, so this file's own
// guards exist to pick the right moment, not to work around a missing limit.

const SESSIONS_KEY         = "zenith_completed_sessions_count";
const LAST_PROMPT_KEY      = "zenith_review_prompt_last_shown_at";
const COOLDOWN_DAYS        = 90;
// Never on the very first completed session: a brand-new user hasn't formed
// an opinion yet, and the loot drop on that exact session is a guaranteed
// Epic (see backend/routes/tasks.js), which would otherwise trigger this
// every single time regardless of how the person actually feels about the app.
const MIN_SESSIONS_BEFORE_PROMPT = 2;

// Called once per real session completion (not per celebration), so later
// checks always see an accurate count. Safe to call even if storage fails.
export async function recordSessionCompleted() {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_KEY);
    const count = (parseInt(raw, 10) || 0) + 1;
    await AsyncStorage.setItem(SESSIONS_KEY, String(count));
  } catch {
    // Worst case the count under-reports and the prompt waits one extra
    // session before it's eligible — never worth surfacing to the player.
  }
}

// Only call this after a real celebration (a lifetime focus-time milestone,
// reaching level 99 on a skill, or an Epic+ drop) has already played and
// closed. Never call it from anywhere the running session timer is on
// screen, and never as part of the reward reveal itself.
export async function maybeRequestReview() {
  try {
    const sessionsRaw = await AsyncStorage.getItem(SESSIONS_KEY);
    if ((parseInt(sessionsRaw, 10) || 0) < MIN_SESSIONS_BEFORE_PROMPT) return;

    const lastShownRaw = await AsyncStorage.getItem(LAST_PROMPT_KEY);
    if (lastShownRaw) {
      const daysSinceLastShown = (Date.now() - parseInt(lastShownRaw, 10)) / (1000 * 60 * 60 * 24);
      if (daysSinceLastShown < COOLDOWN_DAYS) return;
    }

    if (!(await StoreReview.isAvailableAsync())) return;

    // Set before requesting, not after: this is a local "don't ask again
    // soon" guard, not a measure of whether the OS actually showed anything.
    await AsyncStorage.setItem(LAST_PROMPT_KEY, String(Date.now()));
    await StoreReview.requestReview();
  } catch (error) {
    console.error("[reviewPrompt] failed:", error.message);
  }
}
