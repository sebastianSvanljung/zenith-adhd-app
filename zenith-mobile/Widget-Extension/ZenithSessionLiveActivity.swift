import WidgetKit
import SwiftUI

// MARK: - Zenith Brand Colors
private extension Color {
    static let zenithBackground = Color(red: 0.035, green: 0.047, blue: 0.074) // #090c13
    static let zenithAccent = Color(red: 0.133, green: 0.831, blue: 0.933)     // #22d3ee
    // Matches COLORS.green in the app's own colors.js — same "done" color everywhere.
    static let zenithComplete = Color(red: 0.204, green: 0.784, blue: 0.510)   // #34d399
}

// Mirrors SKILL_ICONS in src/constants/skills.js one-for-one, translated from
// Ionicons (the RN app's icon font) to SF Symbols, since the widget process has
// no access to Ionicons' font asset. Keep this in sync when a skill is added
// there — unmapped names fall back to a generic bolt rather than crashing.
private func skillIcon(for skillName: String) -> String {
    let icons: [String: String] = [
        "RESOLVE":     "flame.fill",
        "LOGIC FLOW":  "arrow.triangle.branch",
        "CREATIVITY":  "paintpalette.fill",
        "DISCIPLINE":  "alarm.fill",
        "VITALITY":    "dumbbell.fill",
        "MOMENTUM":    "gauge.high",
        "NUTRITION":   "fork.knife",
        "LOGISTICS":   "briefcase.fill",
        "PRESENCE":    "leaf.fill",
        "RECOVERY":    "bed.double.fill",
        "LEARNING":    "book.fill",
        "ENVIRONMENT": "trash.fill",
    ]
    return icons[skillName.uppercased()] ?? "bolt.fill"
}

struct ZenithSessionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZenithSessionAttributes.self) { context in
            lockScreenView(context: context)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    skillBadge(skillName: context.attributes.skillName)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    expandedTrailing(context: context)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    expandedBottom(context: context)
                }
            } compactLeading: {
                statusIcon(context: context)
            } compactTrailing: {
                compactTrailingContent(context: context)
            } minimal: {
                statusIcon(context: context)
            }
        }
    }

    // MARK: - Lock Screen

    // Deadline passing is detected entirely here, client-side, once a second —
    // not by waiting for the app to call endActivity(). That call only ever
    // fires when someone actually opens the app and collects the session, so
    // relying on it left the widget frozen on a stale countdown (and iOS's own
    // degraded "stale content" treatment) for however long the app stayed
    // closed after time ran out.
    //
    // Pausing a session ends this Activity entirely and starts a fresh one on
    // resume (see TaskContext's handlePause/handleResume) rather than trying to
    // make this view show a "Paused" state — a Live Activity has no way to
    // freeze wall-clock time, so anything short of ending it would eventually
    // show a stale "Session Completed!" for a session that's actually just on
    // hold.
    @ViewBuilder
    private func lockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if timeline.date >= context.state.endTime {
                completedLockScreenView(context: context)
            } else {
                inProgressLockScreenView(context: context)
            }
        }
    }

    @ViewBuilder
    private func inProgressLockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 4) {
                Image(systemName: skillIcon(for: context.attributes.skillName))
                    .font(.caption2)
                    .foregroundStyle(Color.zenithAccent)
                Text(context.attributes.skillName)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.85))
                    .lineLimit(1)
            }

            Text(context.attributes.sessionName)
                .font(.headline)
                .foregroundStyle(.white)
                .lineLimit(1)

            // ProgressView(timerInterval:) ships its own self-updating countdown
            // text bundled with the bar (its CurrentValueLabel is fixed to Text
            // in the API itself — there's no way to opt out of it). A separate
            // Text(timerInterval:) alongside it just showed the same time twice.
            // .font()/.foregroundStyle() on the ProgressView itself do reach that
            // built-in label, which is what actually fixes its low-contrast default.
            ProgressView(timerInterval: context.attributes.startTime...context.state.endTime, countsDown: true)
                .font(.title3.weight(.bold).monospacedDigit())
                .foregroundStyle(Color.zenithAccent)
                .tint(Color.zenithAccent)
        }
        .padding(16)
        .activityBackgroundTint(Color.zenithBackground)
        .activitySystemActionForegroundColor(.white)
    }

    @ViewBuilder
    private func completedLockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        HStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(Color.zenithComplete.opacity(0.18))
                    .frame(width: 44, height: 44)
                Image(systemName: "checkmark")
                    .font(.title3.bold())
                    .foregroundStyle(Color.zenithComplete)
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(context.attributes.sessionName)
                    .font(.headline)
                    .foregroundStyle(.white)
                    .lineLimit(1)
                Text("Session Completed!")
                    .font(.caption)
                    .foregroundStyle(Color.zenithComplete)
                    .lineLimit(1)
            }

            Spacer(minLength: 0)
        }
        .padding(16)
        .activityBackgroundTint(Color.zenithBackground)
        .activitySystemActionForegroundColor(.white)
    }

    // MARK: - Dynamic Island

    @ViewBuilder
    private func expandedTrailing(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if timeline.date >= context.state.endTime {
                Image(systemName: "checkmark.circle.fill")
                    .font(.title3)
                    .foregroundStyle(Color.zenithComplete)
                    .frame(width: 70, alignment: .center)
            } else {
                countdownText(endTime: context.state.endTime, font: .title3.bold())
                    .frame(width: 70, alignment: .center)
            }
        }
    }

    @ViewBuilder
    private func expandedBottom(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if timeline.date >= context.state.endTime {
                Text("Session Completed!")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Color.zenithComplete)
                    .lineLimit(1)
            } else {
                Text(context.attributes.sessionName)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.white)
                    .lineLimit(1)
            }
        }
    }

    @ViewBuilder
    private func compactTrailingContent(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if timeline.date < context.state.endTime {
                countdownText(endTime: context.state.endTime, font: .caption.bold())
                    .frame(width: 50, alignment: .center)
            }
        }
    }

    // MARK: - Shared pieces

    private func countdownText(endTime: Date, font: Font) -> some View {
        Text(timerInterval: Date()...endTime, countsDown: true)
            .font(font)
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .multilineTextAlignment(.center)
            .foregroundStyle(Color.zenithAccent)
    }

    // Compact-leading and minimal Dynamic Island slots — the running skill's own
    // icon, checkmark once the deadline passes, same self-checking pattern as
    // the lock screen and expanded regions.
    private func statusIcon(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if timeline.date >= context.state.endTime {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(Color.zenithComplete)
            } else {
                Image(systemName: skillIcon(for: context.attributes.skillName))
                    .foregroundStyle(Color.zenithAccent)
            }
        }
    }

    private func skillBadge(skillName: String) -> some View {
        HStack(spacing: 4) {
            Image(systemName: skillIcon(for: skillName))
                .font(.caption)
                .foregroundStyle(Color.zenithAccent)
            Text(skillName)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}
