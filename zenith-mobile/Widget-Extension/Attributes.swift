import ActivityKit
import Foundation

struct ZenithSessionAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var endTime: Date
        // Live Activity buttons can't call our API directly (see
        // ToggleSessionPauseIntent), so a paused session freezes its own
        // countdown locally instead of relying on endTime, which keeps
        // ticking wall-clock time regardless of pause state.
        var isPaused: Bool
        var remainingSecondsAtPause: Int

        init(endTime: Date, isPaused: Bool = false, remainingSecondsAtPause: Int = 0) {
            self.endTime = endTime
            self.isPaused = isPaused
            self.remainingSecondsAtPause = remainingSecondsAtPause
        }

        // Swift's synthesized Decodable throws on any missing key regardless of
        // a property's default value — defaults only apply to Swift-side
        // construction, never to Codable synthesis. This app and the widget
        // extension each compile their own copy of this struct into separate
        // targets, so if one target's copy is ever stale (e.g. a build ran
        // before both copies were in sync), an update encoded by the old copy
        // would be missing these keys and would otherwise fail to decode on the
        // other side — silently freezing the widget on its last good state
        // forever instead of just filling in the sensible default.
        enum CodingKeys: String, CodingKey {
            case endTime, isPaused, remainingSecondsAtPause
        }

        init(from decoder: Decoder) throws {
            let container = try decoder.container(keyedBy: CodingKeys.self)
            endTime = try container.decode(Date.self, forKey: .endTime)
            isPaused = try container.decodeIfPresent(Bool.self, forKey: .isPaused) ?? false
            remainingSecondsAtPause = try container.decodeIfPresent(Int.self, forKey: .remainingSecondsAtPause) ?? 0
        }
    }

    var taskId: String
    var sessionName: String
    var skillName: String
    var startTime: Date
}
