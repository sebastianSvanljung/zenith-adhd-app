import DeviceActivity
import Foundation
import ManagedSettings

// Both must match DeepFocusModule.swift, which writes the value this reads.
private let appGroupIdentifier = "group.org.zenithapp.mobile"
private let unblockAtKey = "deepFocusUnblockAt"

// iOS can call a little before the scheduled time.
private let earlyCallToleranceSeconds: TimeInterval = 60

// iOS starts this on its own at the scheduled time, even when Tamiro is closed.
class DeepFocusMonitorExtension: DeviceActivityMonitor {
  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)

    // Replacing or cancelling a schedule can also end it, so the stored time decides.
    // With nothing stored this reads 0 and unblocks: never leave apps stuck.
    let unblockAt = UserDefaults(suiteName: appGroupIdentifier)?.double(forKey: unblockAtKey) ?? 0
    if Date().timeIntervalSince1970 >= unblockAt - earlyCallToleranceSeconds {
      ManagedSettingsStore().clearAllSettings()
    }
  }
}
