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
