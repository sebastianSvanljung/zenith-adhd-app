import DeviceActivity
import Foundation
import ManagedSettings

// iOS can call a little before the scheduled time.
private let earlyCallToleranceSeconds: TimeInterval = 60

// iOS starts this on its own at the scheduled time, even when Tamiro is closed.
class DeepFocusMonitorExtension: DeviceActivityMonitor {
  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)

    if activity == pauseActivity {
      blockAgainAfterPause()
    } else {
      unblockAfterSession()
    }
  }

  // Replacing or cancelling a schedule can also end it, so the stored times decide.
  private func unblockAfterSession() {
    // With nothing stored this reads 0 and unblocks: never leave apps stuck.
    let unblockAt = deepFocusDefaults?.double(forKey: unblockAtKey) ?? 0
    if Date().timeIntervalSince1970 < unblockAt - earlyCallToleranceSeconds {
      return
    }

    ManagedSettingsStore().clearAllSettings()
  }

  private func blockAgainAfterPause() {
    // Nothing stored means Tamiro already resumed or ended the session.
    let reblockAt = deepFocusDefaults?.double(forKey: reblockAtKey) ?? 0
    let unblockAt = deepFocusDefaults?.double(forKey: unblockAtKey) ?? 0
    let now = Date().timeIntervalSince1970
    // A call arriving after the session is over must not block again.
    if reblockAt == 0 || now < reblockAt - earlyCallToleranceSeconds || now >= unblockAt {
      return
    }

    deepFocusDefaults?.removeObject(forKey: reblockAtKey)
    applyShields(loadSelection())
  }
}
