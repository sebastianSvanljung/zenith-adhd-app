import WidgetKit
import SwiftUI

// MARK: - Zenith Brand Colors
private extension Color {
    static let zenithBackground = Color(red: 0.035, green: 0.047, blue: 0.074) // #090c13
    static let zenithAccent = Color(red: 0.498, green: 0.824, blue: 0.812)     // #7fd2cf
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

// Mirrors SKILL_COLORS in src/constants/colors.js one-for-one — the app
// already colors the timer/progress bar per-skill everywhere else
// (SessionScreen, the completion screen), so a widget that stayed one flat
// color regardless of which skill was running was the actual inconsistency,
// not a deviation from it. Falls back to the base accent for anything
// unmapped, same convention as skillIcon(for:).
private func skillColor(for skillName: String) -> Color {
    let colors: [String: Color] = [
        "RESOLVE":     Color(red: 0.973, green: 0.443, blue: 0.443), // #f87171
        "LOGIC FLOW":  Color(red: 0.506, green: 0.549, blue: 0.973), // #818cf8
        "CREATIVITY":  Color(red: 0.957, green: 0.447, blue: 0.714), // #f472b6
        "DISCIPLINE":  Color(red: 0.984, green: 0.573, blue: 0.235), // #fb923c
        "VITALITY":    Color(red: 0.290, green: 0.871, blue: 0.502), // #4ade80
        "MOMENTUM":    Color(red: 0.133, green: 0.827, blue: 0.933), // #22d3ee
        "NUTRITION":   Color(red: 0.204, green: 0.827, blue: 0.600), // #34d399
        "LOGISTICS":   Color(red: 0.376, green: 0.647, blue: 0.980), // #60a5fa
        "PRESENCE":    Color(red: 0.655, green: 0.545, blue: 0.980), // #a78bfa
        "RECOVERY":    Color(red: 0.980, green: 0.800, blue: 0.082), // #facc15
        "LEARNING":    Color(red: 0.910, green: 0.475, blue: 0.976), // #e879f9
        "ENVIRONMENT": Color(red: 0.580, green: 0.639, blue: 0.722), // #94a3b8
    ]
    return colors[skillName.uppercased()] ?? .zenithAccent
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

    // Hierarchy is deliberate here: the countdown is the one thing this widget
    // exists to answer at a glance, so it's the largest, most saturated thing
    // on the card — everything else (skill row, title) is intentionally
    // quieter/neutral so the eye has one obvious place to land, instead of
    // several same-weight elements competing for attention.
    @ViewBuilder
    private func inProgressLockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 4) {
                Image(systemName: skillIcon(for: context.attributes.skillName))
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.55))
                Text(context.attributes.skillName)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.55))
                    .lineLimit(1)
            }

            Text(context.attributes.sessionName)
                .font(.headline)
                .foregroundStyle(.white)
                .lineLimit(1)

            // ProgressView(timerInterval:) bundles its own countdown label with
            // the bar, but iOS renders that specific view specially on the Lock
            // Screen — font/color modifiers reach the label, but size and
            // position don't, so it always stays small and glued to the bar no
            // matter what's set here. Rendering the digits as a plain
            // Text(timerInterval:) instead — which self-updates on its own,
            // no TimelineView needed — gives real control: it can be sized,
            // centered, and placed above the bar, which is now driven manually
            // (ProgressView(value:) inside its own tick) instead of the
            // timerInterval variant.
            VStack(spacing: 2) {
                Text("TIME REMAINING")
                    .font(.system(size: 10, weight: .bold))
                    .tracking(1.4)
                    .foregroundStyle(.white.opacity(0.4))

                Text(timerInterval: context.attributes.startTime...context.state.endTime, countsDown: true)
                    .font(.system(size: 44, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(skillColor(for: context.attributes.skillName))
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
            }
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.vertical, 2)

            TimelineView(.periodic(from: .now, by: 1)) { timeline in
                let total = context.state.endTime.timeIntervalSince(context.attributes.startTime)
                let elapsed = timeline.date.timeIntervalSince(context.attributes.startTime)
                let fraction = total > 0 ? min(max(elapsed / total, 0), 1) : 1
                ProgressView(value: fraction)
                    .tint(skillColor(for: context.attributes.skillName).opacity(0.65))
            }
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
                countdownText(endTime: context.state.endTime, font: .title3.bold(), color: skillColor(for: context.attributes.skillName))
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
                countdownText(endTime: context.state.endTime, font: .caption.bold(), color: skillColor(for: context.attributes.skillName))
                    .frame(width: 50, alignment: .center)
            }
        }
    }

    // MARK: - Shared pieces

    private func countdownText(endTime: Date, font: Font, color: Color) -> some View {
        Text(timerInterval: Date()...endTime, countsDown: true)
            .font(font)
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .multilineTextAlignment(.center)
            .foregroundStyle(color)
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
                    .foregroundStyle(skillColor(for: context.attributes.skillName))
            }
        }
    }

    private func skillBadge(skillName: String) -> some View {
        HStack(spacing: 4) {
            Image(systemName: skillIcon(for: skillName))
                .font(.caption)
                .foregroundStyle(skillColor(for: skillName))
            Text(skillName)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}
