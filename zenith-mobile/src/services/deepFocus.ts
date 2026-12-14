import { AppState } from "react-native";
import { requireOptionalNativeModule, isRunningInExpoGo } from "expo";
import { createPreviewModule } from "./deepFocusPreview";
import { describeError } from "../utils/describeError";
import type { DeepFocusNativeModule, PermissionStatus, SelectionCounts } from "./deepFocusTypes";

export type { PermissionStatus, SelectionCounts } from "./deepFocusTypes";

// The native module only exists in an iOS build, so it is null on Android and in tests.
const nativeDeepFocus: DeepFocusNativeModule | null = requireOptionalNativeModule<DeepFocusNativeModule>("DeepFocus")
  ?? (__DEV__ && isRunningInExpoGo?.() ? createPreviewModule() : null);

const NOTHING_CHOSEN: SelectionCounts = { apps: 0, categories: 0, websites: 0 };

export function isDeepFocusAvailable(): boolean {
  return nativeDeepFocus !== null;
}

export function getPermissionStatus(): PermissionStatus {
  return nativeDeepFocus?.authorizationStatus() ?? "unavailable";
}

// Saying no to Apple's prompt arrives as an error, so the answer is read back afterwards.
export async function requestPermission(): Promise<PermissionStatus> {
  if (!nativeDeepFocus) return "unavailable";
  try {
    return await nativeDeepFocus.requestAuthorization();
  } catch (permissionError) {
    console.warn("[deepFocus] permission not given:", describeError(permissionError));
    return getPermissionStatus();
  }
}

export async function chooseApps(): Promise<SelectionCounts> {
  if (!nativeDeepFocus) return NOTHING_CHOSEN;
  return nativeDeepFocus.chooseApps();
}

export function getSelectionCounts(): SelectionCounts {
  return nativeDeepFocus?.selectionCounts() ?? NOTHING_CHOSEN;
}

/**
 * Blocks the chosen apps until unblockAt (milliseconds since 1970). iOS unblocks them even if
 * Tamiro is closed. Returns false when nothing was blocked: no permission, nothing chosen, a time
 * in the past, or no native module. Throws if iOS refuses the schedule.
 */
export function blockChosenApps(unblockAt: number): boolean {
  return nativeDeepFocus?.blockChosenApps(unblockAt) ?? false;
}

/**
 * Opens the apps for a pause. iOS blocks them again at reblockAt and unblocks them for good at
 * unblockAt, even if Tamiro is closed. Resume with blockChosenApps. Returns false when nothing
 * was blocked to begin with.
 */
export function pauseBlocking(reblockAt: number, unblockAt: number): boolean {
  return nativeDeepFocus?.pauseBlocking(reblockAt, unblockAt) ?? false;
}

export function unblockApps(): void {
  nativeDeepFocus?.unblockApps();
}

export function isBlocking(): boolean {
  return nativeDeepFocus?.isBlocking() ?? false;
}

/** Unblocks and forgets which apps were chosen. */
export function forgetChosenApps(): void {
  nativeDeepFocus?.forgetChosenApps();
}

/**
 * iOS does not always wake the monitor extension (seen after a phone restart), so an overdue block
 * is also lifted when Tamiro starts and each time it comes back to the front. Returns a stop function.
 */
export function watchForExpiredBlocks(): () => void {
  if (!nativeDeepFocus) return () => {};

  nativeDeepFocus.unblockIfExpired();
  const subscription = AppState.addEventListener("change", appState => {
    if (appState === "active") nativeDeepFocus.unblockIfExpired();
  });
  return () => subscription.remove();
}

/** "3 apps, 1 category". Kinds with nothing chosen are left out. */
export function describeSelection({ apps, categories, websites }: SelectionCounts): string {
  const kinds: [count: number, singular: string, plural: string][] = [
    [apps, "app", "apps"],
    [categories, "category", "categories"],
    [websites, "website", "websites"],
  ];
  const parts = kinds
    .filter(([count]) => count > 0)
    .map(([count, singular, plural]) => `${count} ${count === 1 ? singular : plural}`);

  return parts.length > 0 ? parts.join(", ") : "Nothing chosen yet";
}
