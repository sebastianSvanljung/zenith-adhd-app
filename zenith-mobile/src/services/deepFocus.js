import { requireOptionalNativeModule } from "expo";

// The native module only exists in an iOS build, so it is null on Android and in tests.
const nativeDeepFocus = requireOptionalNativeModule("DeepFocus");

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

/** Returns false when nothing was blocked: no permission, nothing chosen, or no native module. */
export function blockChosenApps() {
  return nativeDeepFocus?.blockChosenApps() ?? false;
}

export function unblockApps() {
  nativeDeepFocus?.unblockApps();
}

export function isBlocking() {
  return nativeDeepFocus?.isBlocking() ?? false;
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
