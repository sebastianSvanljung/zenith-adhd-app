import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI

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

      // Resuming after a pause comes through here too, so a pending re-block is cancelled.
      cancelReblock()

      // Scheduled before blocking, so a refused schedule can never leave apps stuck.
      deepFocusDefaults?.set(unblockDate.timeIntervalSince1970, forKey: unblockAtKey)
      try scheduleEnd(of: sessionActivity, at: unblockDate)

      applyShields(selection)
      writeLog("Blocked")
      return true
    }

    // Opens the apps now. iOS blocks them again at reblockAt, and unblocks them at unblockAt.
    Function("pauseBlocking") { (reblockAtMilliseconds: Double, unblockAtMilliseconds: Double) throws -> Bool in
      let reblockDate = Date(timeIntervalSince1970: reblockAtMilliseconds / 1000)
      let unblockDate = Date(timeIntervalSince1970: unblockAtMilliseconds / 1000)
      if !isShielding() || reblockDate <= Date() || unblockDate <= reblockDate {
        return false
      }

      deepFocusDefaults?.set(unblockDate.timeIntervalSince1970, forKey: unblockAtKey)
      deepFocusDefaults?.set(reblockDate.timeIntervalSince1970, forKey: reblockAtKey)
      try scheduleEnd(of: sessionActivity, at: unblockDate)
      try scheduleEnd(of: pauseActivity, at: reblockDate)

      settingsStore.clearAllSettings()
      writeLog("Paused, apps open")
      return true
    }

    Function("unblockApps") { () -> Void in
      writeLog("Unblocked by Tamiro")
      liftBlock()
    }

    // The safety net for when iOS did not wake the extension. With no stored time this
    // reads 0, so a block nobody can account for is lifted too.
    Function("unblockIfExpired") { () -> Bool in
      let unblockAt = deepFocusDefaults?.double(forKey: unblockAtKey) ?? 0
      if !isShielding() || Date().timeIntervalSince1970 < unblockAt {
        return false
      }

      writeLog("Tamiro opened and found an overdue block")
      liftBlock()
      return true
    }

    // For sign-out: the next person on this phone gets no block and no app list.
    Function("forgetChosenApps") { () -> Void in
      liftBlock()
      deepFocusDefaults?.removeObject(forKey: selectionKey)
    }

    Function("isBlocking") { () -> Bool in
      isShielding()
    }

    Function("monitorLog") { () -> [[String: Any]] in
      deepFocusDefaults?.array(forKey: logKey) as? [[String: Any]] ?? []
    }
  }

  private func isShielding() -> Bool {
    let shield = settingsStore.shield
    return !(shield.applications?.isEmpty ?? true)
      || !(shield.webDomains?.isEmpty ?? true)
      || shield.applicationCategories != nil
  }

  // A stored time is removed before its schedule is stopped, because stopping it can
  // wake the extension.
  private func cancelReblock() {
    deepFocusDefaults?.removeObject(forKey: reblockAtKey)
    DeviceActivityCenter().stopMonitoring([pauseActivity])
  }

  private func liftBlock() {
    cancelReblock()
    settingsStore.clearAllSettings()
    deepFocusDefaults?.removeObject(forKey: unblockAtKey)
    DeviceActivityCenter().stopMonitoring([sessionActivity])
  }
}

// The extension acts when the window ends. For short waits its start is already in the past.
private func scheduleEnd(of activity: DeviceActivityName, at endDate: Date) throws {
  let schedule = DeviceActivitySchedule(
    intervalStart: dateParts(endDate.addingTimeInterval(-scheduleWindowSeconds)),
    intervalEnd: dateParts(endDate),
    repeats: false
  )
  try DeviceActivityCenter().startMonitoring(activity, during: schedule)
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

private func saveSelection(_ selection: FamilyActivitySelection) {
  guard let encodedSelection = try? JSONEncoder().encode(selection) else { return }
  deepFocusDefaults?.set(encodedSelection, forKey: selectionKey)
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
