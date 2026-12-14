/** What iOS says about the Screen Time permission, plus "unavailable" when there is no native module. */
export type PermissionStatus = "unavailable" | "notDetermined" | "denied" | "approved";

/** How many apps, categories and websites were picked. Tamiro only ever learns the counts. */
export type SelectionCounts = {
  apps: number;
  categories: number;
  websites: number;
};

/**
 * What the Swift module in modules/deep-focus offers. TypeScript cannot read the Swift, so a
 * change to DeepFocusModule.swift has to be copied here by hand. The Expo Go stand-in is checked
 * against this too, so the fake and the real module cannot drift apart.
 */
export interface DeepFocusNativeModule {
  authorizationStatus(): Exclude<PermissionStatus, "unavailable">;
  requestAuthorization(): Promise<Exclude<PermissionStatus, "unavailable">>;
  chooseApps(): Promise<SelectionCounts>;
  selectionCounts(): SelectionCounts;
  /** Times are milliseconds since 1970. Returns false when nothing was blocked. */
  blockChosenApps(unblockAtMilliseconds: number): boolean;
  pauseBlocking(reblockAtMilliseconds: number, unblockAtMilliseconds: number): boolean;
  unblockApps(): void;
  /** Lifts a block whose time has passed. Returns true when it did. */
  unblockIfExpired(): boolean;
  forgetChosenApps(): void;
  isBlocking(): boolean;
}
