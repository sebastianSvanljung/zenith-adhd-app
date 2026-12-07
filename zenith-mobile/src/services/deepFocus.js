import { AppState } from "react-native";
import { requireOptionalNativeModule, isRunningInExpoGo } from "expo";
import { createPreviewModule } from "./deepFocusPreview";

// The native module only exists in an iOS build, so it is null on Android and in tests.
const nativeDeepFocus = requireOptionalNativeModule("DeepFocus")
  ?? (__DEV__ && isRunningInExpoGo?.() ? createPreviewModule() : null);

const NOTHING_CHOSEN = { apps: 0, categories: 0, websites: 0 };

export function isDeepFocusAvailable() {
  return nativeDeepFocus !== null;
}

/** @returns {"unavailable" | "notDetermined" | "denied" | "approved"} */
export function getPermissionStatus() {
  return nativeDeepFocus?.authorizationStatus() ?? "unavailable";
}

// Saying no to Apple's prompt arrives as an error, so the answer is read back afterwards.
export async function requestPermission() {
  if (!nativeDeepFocus) return "unavailable";
  try {
    return await nativeDeepFocus.requestAuthorization();
  } catch (permissionError) {
    console.warn("[deepFocus] permission not given:", permissionError?.message);
    return getPermissionStatus();
  }
}

export async function chooseApps() {
  if (!nativeDeepFocus) return NOTHING_CHOSEN;
  return nativeDeepFocus.chooseApps();
}

export function getSelectionCounts() {
  return nativeDeepFocus?.selectionCounts() ?? NOTHING_CHOSEN;
}

/**
 * Blocks the chosen apps until unblockAt (milliseconds since 1970). iOS unblocks them even if
 * Tamiro is closed. Returns false when nothing was blocked: no permission, nothing chosen, a time
 * in the past, or no native module. Throws if iOS refuses the schedule.
 */
export function blockChosenApps(unblockAt) {
  return nativeDeepFocus?.blockChosenApps(unblockAt) ?? false;
}

/**
 * Opens the apps for a pause. iOS blocks them again at reblockAt and unblocks them for good at
 * unblockAt, even if Tamiro is closed. Resume with blockChosenApps. Returns false when nothing
 * was blocked to begin with.
 */
export function pauseBlocking(reblockAt, unblockAt) {
  return nativeDeepFocus?.pauseBlocking(reblockAt, unblockAt) ?? false;
}

export function unblockApps() {
  nativeDeepFocus?.unblockApps();
}

export function isBlocking() {
  return nativeDeepFocus?.isBlocking() ?? false;
}

/** Unblocks and forgets which apps were chosen. */
export function forgetChosenApps() {
  nativeDeepFocus?.forgetChosenApps();
}

/**
 * iOS does not always wake the monitor extension (seen after a phone restart), so an overdue block
 * is also lifted when Tamiro starts and each time it comes back to the front. Returns a stop function.
 */
export function watchForExpiredBlocks() {
  if (!nativeDeepFocus) return () => {};

  nativeDeepFocus.unblockIfExpired();
  const subscription = AppState.addEventListener("change", appState => {
    if (appState === "active") nativeDeepFocus.unblockIfExpired();
  });
  return () => subscription.remove();
}

/** Temporary, for the trial card. Oldest first: [{ at: milliseconds, event: string }] */
export function getMonitorLog() {
  return nativeDeepFocus?.monitorLog() ?? [];
}

/** "3 apps, 1 category". Kinds with nothing chosen are left out. */
export function describeSelection({ apps, categories, websites }) {
  const parts = [
    [apps, "app", "apps"],
    [categories, "category", "categories"],
    [websites, "website", "websites"],
  ]
    .filter(([count]) => count > 0)
    .map(([count, singular, plural]) => `${count} ${count === 1 ? singular : plural}`);

  return parts.length > 0 ? parts.join(", ") : "Nothing chosen yet";
}
