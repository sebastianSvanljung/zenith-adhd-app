import ActivityKit
import Foundation

struct ZenithSessionAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var endTime: Date
        // Live Activity buttons can't call our API directly (see
        // ToggleSessionPauseIntent), so a paused session freezes its own
        // countdown locally instead of relying on endTime, which keeps
        // ticking wall-clock time regardless of pause state.
        var isPaused: Bool = false
        var remainingSecondsAtPause: Int = 0
    }

    var taskId: String
    var sessionName: String
    var skillName: String
    var startTime: Date
}
