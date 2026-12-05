import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI

// The app list is stored in the App Group so an extension, which runs as a separate
// program, can read it too.
private let appGroupIdentifier = "group.org.zenithapp.mobile"
private let selectionKey = "deepFocusSelection"
// DeepFocusMonitorExtension.swift reads this one.
private let unblockAtKey = "deepFocusUnblockAt"
private let sessionActivity = DeviceActivityName("deepFocusSession")
// iOS refuses schedules shorter than 15 minutes.
private let scheduleWindowSeconds: TimeInterval = 16 * 60

public class DeepFocusModule: Module {
  private let settingsStore = ManagedSettingsStore()

  public func definition() -> ModuleDefinition {
    Name("DeepFocus")

    Function("authorizationStatus") { () -> String in
      authorizationStatusName()
    }

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      Task { @MainActor in
        do {
          try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
          promise.resolve(authorizationStatusName())
        } catch {
          promise.reject("ERR_DEEP_FOCUS_PERMISSION", error.localizedDescription)
        }
      }
    }

    // Opens Apple's own picker. We never learn which apps were picked, only how many.
    AsyncFunction("chooseApps") { (promise: Promise) in
      Task { @MainActor in
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.reject("ERR_DEEP_FOCUS_PICKER", "No screen to show the app picker on")
          return
        }

        var pickerController: UIViewController?
        let picker = AppPickerSheet(selection: loadSelection()) { chosenSelection in
          if let chosenSelection {
            saveSelection(chosenSelection)
          }
          pickerController?.dismiss(animated: true)
          promise.resolve(selectionCounts(loadSelection()))
        }

        let controller = UIHostingController(rootView: picker)
        // Swiping the sheet away would leave the promise unanswered.
        controller.isModalInPresentation = true
        pickerController = controller
        presenter.present(controller, animated: true)
      }
    }

    Function("selectionCounts") { () -> [String: Int] in
      selectionCounts(loadSelection())
    }

    Function("blockChosenApps") { (unblockAtMilliseconds: Double) throws -> Bool in
      let unblockDate = Date(timeIntervalSince1970: unblockAtMilliseconds / 1000)
      let selection = loadSelection()
      let nothingChosen = selectionCounts(selection).values.allSatisfy { $0 == 0 }
      if authorizationStatusName() != "approved" || nothingChosen || unblockDate <= Date() {
        return false
      }

      // Scheduled before blocking, so a refused schedule can never leave apps stuck.
      try scheduleUnblock(at: unblockDate)

      settingsStore.shield.applications = selection.applicationTokens
      settingsStore.shield.webDomains = selection.webDomainTokens
      settingsStore.shield.applicationCategories = .specific(selection.categoryTokens)
      settingsStore.shield.webDomainCategories = .specific(selection.categoryTokens)
      return true
    }

    Function("unblockApps") { () -> Void in
      settingsStore.clearAllSettings()
      UserDefaults(suiteName: appGroupIdentifier)?.removeObject(forKey: unblockAtKey)
      DeviceActivityCenter().stopMonitoring([sessionActivity])
    }

    Function("isBlocking") { () -> Bool in
      let shield = settingsStore.shield
      return !(shield.applications?.isEmpty ?? true)
        || !(shield.webDomains?.isEmpty ?? true)
        || shield.applicationCategories != nil
    }
  }
}

private func scheduleUnblock(at unblockDate: Date) throws {
  UserDefaults(suiteName: appGroupIdentifier)?.set(unblockDate.timeIntervalSince1970, forKey: unblockAtKey)

  // The window ends at the unblock time. For short sessions its start is already in the past.
  let schedule = DeviceActivitySchedule(
    intervalStart: dateParts(unblockDate.addingTimeInterval(-scheduleWindowSeconds)),
    intervalEnd: dateParts(unblockDate),
    repeats: false
  )
  try DeviceActivityCenter().startMonitoring(sessionActivity, during: schedule)
}

// The date is included so a window that crosses midnight is not read as the wrong day.
private func dateParts(_ date: Date) -> DateComponents {
  return Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
}

private func authorizationStatusName() -> String {
  let status = AuthorizationCenter.shared.authorizationStatus
  if status == .notDetermined { return "notDetermined" }
  if status == .denied { return "denied" }
  // Anything else is a form of approval, including cases newer iOS versions add.
  return "approved"
}

private func loadSelection() -> FamilyActivitySelection {
  guard
    let savedData = UserDefaults(suiteName: appGroupIdentifier)?.data(forKey: selectionKey),
    let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: savedData)
  else {
    return FamilyActivitySelection()
  }
  return selection
}

private func saveSelection(_ selection: FamilyActivitySelection) {
  guard let encodedSelection = try? JSONEncoder().encode(selection) else { return }
  UserDefaults(suiteName: appGroupIdentifier)?.set(encodedSelection, forKey: selectionKey)
}

private func selectionCounts(_ selection: FamilyActivitySelection) -> [String: Int] {
  return [
    "apps": selection.applicationTokens.count,
    "categories": selection.categoryTokens.count,
    "websites": selection.webDomainTokens.count,
  ]
}

private struct AppPickerSheet: View {
  @State var selection: FamilyActivitySelection
  // Called with nil when the person cancels.
  let onFinish: (FamilyActivitySelection?) -> Void

  var body: some View {
    NavigationStack {
      FamilyActivityPicker(selection: $selection)
        .navigationTitle("Choose apps")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button("Cancel") { onFinish(nil) }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button("Done") { onFinish(selection) }
          }
        }
    }
  }
}
