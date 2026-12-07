import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

// Compiled into both Tamiro and the monitor extension, which are separate programs.
// The App Group is the only storage both can reach.
let deepFocusDefaults = UserDefaults(suiteName: "group.org.zenithapp.mobile")

let selectionKey = "deepFocusSelection"
let unblockAtKey = "deepFocusUnblockAt"
let reblockAtKey = "deepFocusReblockAt"
let logKey = "deepFocusLog"

let sessionActivity = DeviceActivityName("deepFocusSession")
let pauseActivity = DeviceActivityName("deepFocusPause")

func loadSelection() -> FamilyActivitySelection {
  guard
    let savedData = deepFocusDefaults?.data(forKey: selectionKey),
    let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: savedData)
  else {
    return FamilyActivitySelection()
  }
  return selection
}

func applyShields(_ selection: FamilyActivitySelection) {
  let settingsStore = ManagedSettingsStore()
  settingsStore.shield.applications = selection.applicationTokens
  settingsStore.shield.webDomains = selection.webDomainTokens
  settingsStore.shield.applicationCategories = .specific(selection.categoryTokens)
  settingsStore.shield.webDomainCategories = .specific(selection.categoryTokens)
}

// Temporary, goes with the trial card: a short history of what happened and when.
func writeLog(_ event: String) {
  let entry: [String: Any] = ["at": Date().timeIntervalSince1970 * 1000, "event": event]
  let entries = (deepFocusDefaults?.array(forKey: logKey) as? [[String: Any]] ?? []) + [entry]
  deepFocusDefaults?.set(Array(entries.suffix(12)), forKey: logKey)
}
