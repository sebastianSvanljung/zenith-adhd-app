import AppIntents
import ActivityKit

// Same App Group as Module.swift/liveActivity.js use, and the same literal
// mailbox keys — duplicated rather than shared because this file compiles into
// the widget extension target and Module.swift compiles into the main app
// target, so a shared Swift constant isn't visible across the two.
private let zenithAppGroupIdentifier = "group.org.zenithapp.mobile"

@available(iOS 17.0, *)
struct ToggleSessionPauseIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pause or Resume Session"

    @Parameter(title: "Task ID")
    var taskId: String

    init() {
        self.taskId = ""
    }

    init(taskId: String) {
        self.taskId = taskId
    }

    // LiveActivityIntent runs this in the widget extension's own process,
    // without opening the app — so it can't call our pause/resume API, which
    // needs a Clerk auth token only the RN app ever holds. It flips the
    // Activity's own display immediately so the tap feels instant, and drops a
    // pending action in the shared App Group for the app to reconcile against
    // the real API next time it's foregrounded (TaskContext's
    // reconcilePendingWidgetAction).
    func perform() async throws -> some IntentResult {
        let defaults = UserDefaults(suiteName: zenithAppGroupIdentifier)

        for activity in Activity<ZenithSessionAttributes>.activities {
            let state = activity.content.state
            let newState: ZenithSessionAttributes.ContentState

            if state.isPaused {
                let newEndTime = Date().addingTimeInterval(TimeInterval(state.remainingSecondsAtPause))
                newState = ZenithSessionAttributes.ContentState(endTime: newEndTime, isPaused: false, remainingSecondsAtPause: 0)
                defaults?.set("resume", forKey: "pendingWidgetAction")
            } else {
                let remaining = max(0, Int(state.endTime.timeIntervalSinceNow))
                newState = ZenithSessionAttributes.ContentState(endTime: state.endTime, isPaused: true, remainingSecondsAtPause: remaining)
                defaults?.set("pause", forKey: "pendingWidgetAction")
                defaults?.set(remaining, forKey: "pendingWidgetRemainingSeconds")
            }

            defaults?.set(taskId, forKey: "pendingWidgetTaskId")
            await activity.update(ActivityContent(state: newState, staleDate: nil))
        }

        return .result()
    }
}
