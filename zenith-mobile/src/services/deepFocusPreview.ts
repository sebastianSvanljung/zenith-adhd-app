import type { DeepFocusNativeModule, SelectionCounts } from "./deepFocusTypes";

// Stands in for the native module inside Expo Go, which does not contain it, so the screens
// can be looked at there. Nothing is really blocked.

export function createPreviewModule(): DeepFocusNativeModule {
  let status: ReturnType<DeepFocusNativeModule["authorizationStatus"]> = "notDetermined";
  let counts: SelectionCounts = { apps: 0, categories: 0, websites: 0 };

  return {
    authorizationStatus: () => status,
    requestAuthorization: async () => {
      status = "approved";
      return status;
    },
    chooseApps: async () => {
      counts = { apps: 3, categories: 1, websites: 0 };
      return counts;
    },
    selectionCounts: () => counts,
    blockChosenApps: () => true,
    pauseBlocking: () => true,
    unblockApps: () => {},
    unblockIfExpired: () => false,
    forgetChosenApps: () => {
      counts = { apps: 0, categories: 0, websites: 0 };
    },
    isBlocking: () => false,
  };
}
