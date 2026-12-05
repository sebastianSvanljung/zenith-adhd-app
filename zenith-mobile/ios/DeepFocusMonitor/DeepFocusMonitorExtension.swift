import DeviceActivity
import Foundation
import ManagedSettings

// These three must match DeepFocusModule.swift.
private let appGroupIdentifier = "group.org.zenithapp.mobile"
private let unblockAtKey = "deepFocusUnblockAt"
private let logKey = "deepFocusLog"

// iOS can call a little before the scheduled time.
private let earlyCallToleranceSeconds: TimeInterval = 60

// iOS starts this on its own at the scheduled time, even when Tamiro is closed.
class DeepFocusMonitorExtension: DeviceActivityMonitor {
  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    writeLog("iOS started the timer")
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)

    // Replacing or cancelling a schedule can also end it, so the stored time decides.
    // With nothing stored this reads 0 and unblocks: never leave apps stuck.
    let unblockAt = UserDefaults(suiteName: appGroupIdentifier)?.double(forKey: unblockAtKey) ?? 0
    if Date().timeIntervalSince1970 < unblockAt - earlyCallToleranceSeconds {
      writeLog("iOS ended the timer early, kept blocking")
      return
    }

    ManagedSettingsStore().clearAllSettings()
    writeLog(unblockAt == 0 ? "iOS ended the timer, nothing left to lift" : "iOS ended the timer and unblocked")
  }
}

// Temporary, goes with the trial card: a short history of what happened and when.
private func writeLog(_ event: String) {
  let sharedDefaults = UserDefaults(suiteName: appGroupIdentifier)
  let entry: [String: Any] = ["at": Date().timeIntervalSince1970 * 1000, "event": event]
  let entries = (sharedDefaults?.array(forKey: logKey) as? [[String: Any]] ?? []) + [entry]
  sharedDefaults?.set(Array(entries.suffix(12)), forKey: logKey)
}
