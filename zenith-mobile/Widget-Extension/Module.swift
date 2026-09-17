import ExpoModulesCore
import ActivityKit
import WidgetKit

// Must match the "groupIdentifier" set in app.json for react-native-widget-extension,
// and the same literal in ZenithStreakWidget.swift — this file compiles into the main
// app target, that one into the widget extension target, so the constant can't be
// shared directly across the two.
private let zenithAppGroup = "group.org.zenithapp.mobile"
private let streakDefaultsKey = "currentStreak"

// Mailbox keys for a Live Activity button's pause/resume tap. The widget
// extension has no way to hold a valid Clerk auth token to call our pause/resume
// API itself, so ToggleSessionPauseIntent (in the widget extension target) just
// drops a pending action here and flips the Activity's own display right away;
// the app reconciles it against the real API next time it's foregrounded. Same
// literal strings are used on both sides since the constant can't be shared
// across targets either.
private let pendingActionKey    = "pendingWidgetAction"
private let pendingTaskIdKey    = "pendingWidgetTaskId"
private let pendingRemainingKey = "pendingWidgetRemainingSeconds"

public class ReactNativeWidgetExtensionModule: Module {
    public func definition() -> ModuleDefinition {
        Name("ReactNativeWidgetExtension")

        Function("updateStreak") { (streak: Int) -> Void in
            UserDefaults(suiteName: zenithAppGroup)?.set(streak, forKey: streakDefaultsKey)
            WidgetCenter.shared.reloadTimelines(ofKind: "ZenithStreakWidget")
        }

        Function("areActivitiesEnabled") { () -> Bool in
            if #available(iOS 16.2, *) {
                return ActivityAuthorizationInfo().areActivitiesEnabled
            } else {
                return false
            }
        }

        Function("startActivity") { (taskId: String, sessionName: String, skillName: String, durationSeconds: Int) -> Void in
            if #available(iOS 16.2, *) {
                let startTime = Date()
                let endTime = Calendar.current.date(byAdding: .second, value: durationSeconds, to: startTime)!
                let attributes = ZenithSessionAttributes(taskId: taskId, sessionName: sessionName, skillName: skillName, startTime: startTime)
                let contentState = ZenithSessionAttributes.ContentState(endTime: endTime, isPaused: false, remainingSecondsAtPause: 0)
                let activityContent = ActivityContent(state: contentState, staleDate: endTime)

                do {
                    let activity = try Activity.request(attributes: attributes, content: activityContent)
                    print("Started Zenith session Live Activity: \(activity.id)")
                } catch {
                    print("Error starting Zenith Live Activity: \(error.localizedDescription)")
                }
            }
        }

        // Also doubles as "resume": a fresh endTime with isPaused reset to false
        // is exactly what coming out of a pause looks like.
        Function("updateActivity") { (durationSeconds: Int) -> Void in
            if #available(iOS 16.2, *) {
                let newEndTime = Calendar.current.date(byAdding: .second, value: durationSeconds, to: Date())!
                let contentState = ZenithSessionAttributes.ContentState(endTime: newEndTime, isPaused: false, remainingSecondsAtPause: 0)
                let updatedContent = ActivityContent(state: contentState, staleDate: newEndTime)

                Task {
                    for activity in Activity<ZenithSessionAttributes>.activities {
                        await activity.update(updatedContent)
                    }
                }
            }
        }

        Function("pauseActivity") { (remainingSeconds: Int) -> Void in
            if #available(iOS 16.2, *) {
                Task {
                    for activity in Activity<ZenithSessionAttributes>.activities {
                        let contentState = ZenithSessionAttributes.ContentState(
                            endTime: activity.content.state.endTime,
                            isPaused: true,
                            remainingSecondsAtPause: remainingSeconds
                        )
                        // No staleDate — a paused session has no deadline to go stale against.
                        await activity.update(ActivityContent(state: contentState, staleDate: nil))
                    }
                }
            }
        }

        Function("endActivity") { () -> Void in
            if #available(iOS 16.2, *) {
                Task {
                    for activity in Activity<ZenithSessionAttributes>.activities {
                        await activity.end(nil, dismissalPolicy: .immediate)
                    }
                }
            }
        }

        Function("getPendingWidgetAction") { () -> [String: Any]? in
            let defaults = UserDefaults(suiteName: zenithAppGroup)
            guard let action = defaults?.string(forKey: pendingActionKey) else { return nil }
            return [
                "action": action,
                "taskId": defaults?.string(forKey: pendingTaskIdKey) ?? "",
                "remainingSeconds": defaults?.integer(forKey: pendingRemainingKey) ?? 0,
            ]
        }

        Function("clearPendingWidgetAction") { () -> Void in
            let defaults = UserDefaults(suiteName: zenithAppGroup)
            defaults?.removeObject(forKey: pendingActionKey)
            defaults?.removeObject(forKey: pendingTaskIdKey)
            defaults?.removeObject(forKey: pendingRemainingKey)
        }
    }
}
