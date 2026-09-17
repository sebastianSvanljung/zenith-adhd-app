import WidgetKit
import SwiftUI

// MARK: - Zenith Brand Colors
private extension Color {
    static let zenithBackground = Color(red: 0.035, green: 0.047, blue: 0.074) // #090c13
    static let zenithAccent = Color(red: 0.133, green: 0.831, blue: 0.933)     // #22d3ee
    // Matches COLORS.green in the app's own colors.js — same "done" color everywhere.
    static let zenithComplete = Color(red: 0.204, green: 0.784, blue: 0.510)   // #34d399
    // Matches the "Roadmap" gold used across the rest of Zenith's brand system.
    static let zenithPaused = Color(red: 0.984, green: 0.749, blue: 0.141)     // #fbbf24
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

private func formattedDuration(_ totalSeconds: Int) -> String {
    let clamped = max(0, totalSeconds)
    return String(format: "%d:%02d", clamped / 60, clamped % 60)
}

struct ZenithSessionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZenithSessionAttributes.self) { context in
            lockScreenView(context: context)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    skillBadge(context: context)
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

    // isPaused is branched on directly here, outside any TimelineView — it only
    // ever changes via an explicit activity.update() (from the app or the
    // widget's own button), which WidgetKit already re-renders this closure for
    // on its own. A pause/resume button placed inside a TimelineView instead
    // (the first version of this file did exactly that) gets torn down and
    // rebuilt every single tick, which can silently eat the tap gesture on a
    // real device — this structure keeps the button's view identity stable.
    @ViewBuilder
    private func lockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        if context.state.isPaused {
            pausedLockScreenView(context: context)
        } else {
            runningLockScreenView(context: context)
        }
    }

    @ViewBuilder
    private func runningLockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                HStack(spacing: 5) {
                    Image(systemName: skillIcon(for: context.attributes.skillName))
                        .font(.caption)
                        .foregroundStyle(Color.zenithAccent)
                    Text(context.attributes.skillName)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.85))
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                if #available(iOS 17.0, *) {
                    Button(intent: ToggleSessionPauseIntent(taskId: context.attributes.taskId)) {
                        HStack(spacing: 4) {
                            Image(systemName: "pause.fill")
                            Text("Pause")
                        }
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.white.opacity(0.14), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }

            Text(context.attributes.sessionName)
                .font(.headline)
                .foregroundStyle(.white)
                .lineLimit(1)

            // Only the ticking countdown/completion swap lives inside a
            // TimelineView — deliberately narrow so the button and header above
            // are never recreated by its per-second tick.
            TimelineView(.periodic(from: .now, by: 1)) { timeline in
                if timeline.date >= context.state.endTime {
                    HStack(spacing: 8) {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Color.zenithComplete)
                        Text("Session Completed!")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Color.zenithComplete)
                            .lineLimit(1)
                    }
                } else {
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
            }
        }
        .padding(16)
        .activityBackgroundTint(Color.zenithBackground)
        .activitySystemActionForegroundColor(.white)
    }

    @ViewBuilder
    private func pausedLockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                HStack(spacing: 5) {
                    Image(systemName: skillIcon(for: context.attributes.skillName))
                        .font(.caption)
                        .foregroundStyle(Color.zenithPaused)
                    Text(context.attributes.skillName)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.85))
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                if #available(iOS 17.0, *) {
                    Button(intent: ToggleSessionPauseIntent(taskId: context.attributes.taskId)) {
                        HStack(spacing: 4) {
                            Image(systemName: "play.fill")
                            Text("Resume")
                        }
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.zenithPaused, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }

            Text(context.attributes.sessionName)
                .font(.headline)
                .foregroundStyle(.white)
                .lineLimit(1)

            HStack(spacing: 8) {
                Image(systemName: "pause.circle.fill")
                    .foregroundStyle(Color.zenithPaused)
                Text("Paused — \(formattedDuration(context.state.remainingSecondsAtPause)) left")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.zenithPaused)
                    .lineLimit(1)
            }
        }
        .padding(16)
        .activityBackgroundTint(Color.zenithBackground)
        .activitySystemActionForegroundColor(.white)
    }

    // MARK: - Dynamic Island

    @ViewBuilder
    private func expandedTrailing(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if context.state.isPaused {
                pausedTimeText(seconds: context.state.remainingSecondsAtPause, font: .title3.bold())
                    .frame(width: 74, alignment: .center)
            } else if timeline.date >= context.state.endTime {
                Image(systemName: "checkmark.circle.fill")
                    .font(.title3)
                    .foregroundStyle(Color.zenithComplete)
                    .frame(width: 74, alignment: .center)
            } else {
                countdownText(endTime: context.state.endTime, font: .title3.bold())
                    .frame(width: 74, alignment: .center)
            }
        }
    }

    // The pause/resume button sits directly in this HStack, outside the inner
    // TimelineView, for the same reason as the lock screen — see
    // runningLockScreenView's comment.
    @ViewBuilder
    private func expandedBottom(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        HStack(spacing: 10) {
            if context.state.isPaused {
                Text("Paused")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.zenithPaused)
                    .lineLimit(1)
            } else {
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

            Spacer(minLength: 8)

            if #available(iOS 17.0, *) {
                Button(intent: ToggleSessionPauseIntent(taskId: context.attributes.taskId)) {
                    Image(systemName: context.state.isPaused ? "play.fill" : "pause.fill")
                        .font(.callout.bold())
                        .foregroundStyle(context.state.isPaused ? Color.zenithPaused : Color.zenithAccent)
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.plain)
            }
        }
    }

    @ViewBuilder
    private func compactTrailingContent(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if context.state.isPaused {
                Text("Paused")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(Color.zenithPaused)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .frame(width: 50, alignment: .center)
            } else if timeline.date < context.state.endTime {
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

    private func pausedTimeText(seconds: Int, font: Font) -> some View {
        Text(formattedDuration(seconds))
            .font(font)
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .multilineTextAlignment(.center)
            .foregroundStyle(Color.zenithPaused)
    }

    // Compact-leading and minimal Dynamic Island slots — the running skill's own
    // icon, a pause glyph while paused, a checkmark once the deadline passes.
    private func statusIcon(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if context.state.isPaused {
                Image(systemName: "pause.fill")
                    .foregroundStyle(Color.zenithPaused)
            } else if timeline.date >= context.state.endTime {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(Color.zenithComplete)
            } else {
                Image(systemName: skillIcon(for: context.attributes.skillName))
                    .foregroundStyle(Color.zenithAccent)
            }
        }
    }

    private func skillBadge(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        HStack(spacing: 4) {
            Image(systemName: context.state.isPaused ? "pause.fill" : skillIcon(for: context.attributes.skillName))
                .font(.caption)
                .foregroundStyle(context.state.isPaused ? Color.zenithPaused : Color.zenithAccent)
            Text(context.attributes.skillName)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}
