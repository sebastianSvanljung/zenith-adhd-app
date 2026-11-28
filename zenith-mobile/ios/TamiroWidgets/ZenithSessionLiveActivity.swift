import WidgetKit
import SwiftUI

private struct RGB {
    let red: Double
    let green: Double
    let blue: Double

    init(red: Double, green: Double, blue: Double) {
        self.red = red
        self.green = green
        self.blue = blue
    }

    init(_ hex: UInt32) {
        red = Double((hex >> 16) & 0xff) / 255
        green = Double((hex >> 8) & 0xff) / 255
        blue = Double(hex & 0xff) / 255
    }

    var color: Color { Color(red: red, green: green, blue: blue) }

    func mixed(with other: RGB, amount: Double) -> RGB {
        RGB(
            red: red + (other.red - red) * amount,
            green: green + (other.green - green) * amount,
            blue: blue + (other.blue - blue) * amount
        )
    }
}

private enum Palette {
    // The app's pop-up surface on the Aurora theme, which the Home skill cards are tinted from.
    static let cardBase = RGB(0x18232e)
    static let accent = RGB(0x7fd2cf)
    static let ink = RGB(0x030712).color
    static let done = RGB(0x22c55e).color
    static let softText = Color.white.opacity(0.8)
}

// Mirrors SKILL_COLORS in src/constants/colors.js (a test keeps them equal).
private let skillColors: [String: RGB] = [
    "RESOLVE": RGB(0xf87171),
    "LOGIC FLOW": RGB(0x818cf8),
    "CREATIVITY": RGB(0xf472b6),
    "DISCIPLINE": RGB(0xfb923c),
    "VITALITY": RGB(0x4ade80),
    "MOMENTUM": RGB(0x22d3ee),
    "NUTRITION": RGB(0x34d399),
    "LOGISTICS": RGB(0x60a5fa),
    "PRESENCE": RGB(0xa78bfa),
    "RECOVERY": RGB(0xfacc15),
    "LEARNING": RGB(0xe879f9),
    "ENVIRONMENT": RGB(0x94a3b8),
]

private let skillCardTint = 0.18
// The height of an unscaled linear ProgressView.
private let systemBarHeight: CGFloat = 4
// The server fails a session that is not collected this long after its end
// (backend/cron/sessionExpiry.js).
private let collectWindowMinutes: Double = 30

private typealias SessionContext = ActivityViewContext<ZenithSessionAttributes>

private func skillRGB(_ skillName: String) -> RGB {
    skillColors[skillName.uppercased()] ?? Palette.accent
}

private func cardColor(_ skillName: String) -> Color {
    Palette.cardBase.mixed(with: skillRGB(skillName), amount: skillCardTint).color
}

// `isStale` turns true at the end time without the app being opened.
private func isFinished(_ context: SessionContext) -> Bool {
    context.isStale || Date() >= context.state.endTime
}

// Never built from the current time: a range that ends before it starts crashes.
private func sessionRange(_ context: SessionContext) -> ClosedRange<Date> {
    let start = context.attributes.startTime
    return start...max(start, context.state.endTime)
}

private func lastsAnHourOrMore(_ context: SessionContext) -> Bool {
    context.state.endTime.timeIntervalSince(context.attributes.startTime) >= 3600
}

private struct SkillTile: View {
    let skillName: String
    let size: CGFloat
    let glyphSize: CGFloat

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
            .fill(skillRGB(skillName).color)
            .frame(width: size, height: size)
            .overlay(glyph.foregroundStyle(Palette.ink))
    }

    @ViewBuilder
    private var glyph: some View {
        if skillColors[skillName.uppercased()] != nil {
            Image("glyph-" + skillName.lowercased().replacingOccurrences(of: " ", with: "-"))
                .resizable()
                .scaledToFit()
                .frame(width: glyphSize, height: glyphSize)
        } else {
            Image(systemName: "timer")
                .font(.system(size: glyphSize * 0.75, weight: .semibold))
        }
    }
}

private struct DoneDisc: View {
    let size: CGFloat

    var body: some View {
        Circle()
            .fill(Palette.done)
            .frame(width: size, height: size)
            .overlay(
                Image(systemName: "checkmark")
                    .font(.system(size: size * 0.5, weight: .heavy))
                    .foregroundStyle(Palette.ink)
            )
            .accessibilityLabel("Complete")
    }
}

// A system timer bar, so it fills by itself while the app is closed.
private struct SessionBar: View {
    let context: SessionContext
    let height: CGFloat

    var body: some View {
        ProgressView(
            timerInterval: sessionRange(context),
            countsDown: false,
            label: { EmptyView() },
            currentValueLabel: { EmptyView() }
        )
        .progressViewStyle(.linear)
        .tint(skillRGB(context.attributes.skillName).color)
        .scaleEffect(x: 1, y: height / systemBarHeight, anchor: .center)
        .frame(height: height)
        .background(Color.black.opacity(0.45))
        .clipShape(Capsule())
        .accessibilityHidden(true)
    }
}

private struct SessionNames: View {
    let context: SessionContext
    let titleSize: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(context.attributes.sessionName)
                .font(.system(size: titleSize, weight: .semibold))
                .foregroundStyle(.white)
                .lineLimit(1)
            Text(context.attributes.skillName)
                .font(.system(size: 13))
                .foregroundStyle(Palette.softText)
                .lineLimit(1)
        }
    }
}

private struct Countdown: View {
    let context: SessionContext
    let size: CGFloat
    let alignment: TextAlignment

    var body: some View {
        Text(timerInterval: sessionRange(context), countsDown: true)
            .font(.system(size: size, weight: .bold))
            .monospacedDigit()
            .foregroundStyle(.white)
            .multilineTextAlignment(alignment)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

private struct EndsAt: View {
    let context: SessionContext
    let size: CGFloat

    var body: some View {
        Text("Ends \(context.state.endTime, style: .time)")
            .font(.system(size: size, weight: .semibold))
            .foregroundStyle(Palette.softText)
            .lineLimit(1)
    }
}

private struct RunningCard: View {
    let context: SessionContext

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                SkillTile(skillName: context.attributes.skillName, size: 52, glyphSize: 34)
                SessionNames(context: context, titleSize: 16)
                Spacer(minLength: 0)
            }
            HStack(alignment: .lastTextBaseline, spacing: 8) {
                Countdown(context: context, size: 44, alignment: .leading)
                EndsAt(context: context, size: 14).fixedSize()
            }
            .padding(.top, 6)
            .padding(.bottom, 8)
            SessionBar(context: context, height: 10)
        }
    }
}

private struct FinishedPanel: View {
    let context: SessionContext

    private var collectBy: Date {
        context.state.endTime.addingTimeInterval(collectWindowMinutes * 60)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 7) {
                DoneDisc(size: 20)
                Text("Session complete")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
            }
            Text("Collect by")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(Palette.softText)
                .padding(.top, 8)
            Text(collectBy, style: .time)
                .font(.system(size: 50, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(.white)
                .multilineTextAlignment(.center)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}

// Pausing a session ends this activity and starts a new one on resume (TaskContext's
// handlePause and handleResume), because a Live Activity cannot freeze time.
struct ZenithSessionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZenithSessionAttributes.self) { context in
            lockScreenView(context: context)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    expandedView(context: context)
                }
            } compactLeading: {
                compactLeadingView(context: context)
            } compactTrailing: {
                compactTrailingView(context: context)
            } minimal: {
                minimalView(context: context)
            }
        }
    }

    private func lockScreenView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        Group {
            if isFinished(context) {
                FinishedPanel(context: context)
            } else {
                RunningCard(context: context)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .activityBackgroundTint(cardColor(context.attributes.skillName))
        .activitySystemActionForegroundColor(.white)
    }

    @ViewBuilder
    private func expandedView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        if isFinished(context) {
            FinishedPanel(context: context)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 12) {
                    SkillTile(skillName: context.attributes.skillName, size: 48, glyphSize: 32)
                    SessionNames(context: context, titleSize: 15)
                    Spacer(minLength: 0)
                    Countdown(context: context, size: 32, alignment: .trailing)
                        .frame(width: lastsAnHourOrMore(context) ? 130 : 96)
                }
                SessionBar(context: context, height: 8)
                EndsAt(context: context, size: 13)
            }
        }
    }

    @ViewBuilder
    private func compactLeadingView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        if isFinished(context) {
            DoneDisc(size: 24)
        } else {
            SkillTile(skillName: context.attributes.skillName, size: 25, glyphSize: 18)
        }
    }

    @ViewBuilder
    private func compactTrailingView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        if isFinished(context) {
            Text("Done")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.white)
        } else {
            Countdown(context: context, size: 14, alignment: .trailing)
                .frame(width: lastsAnHourOrMore(context) ? 56 : 44)
        }
    }

    @ViewBuilder
    private func minimalView(context: ActivityViewContext<ZenithSessionAttributes>) -> some View {
        if isFinished(context) {
            DoneDisc(size: 27)
        } else {
            VStack(spacing: 3) {
                SkillTile(skillName: context.attributes.skillName, size: 21, glyphSize: 16)
                SessionBar(context: context, height: 4)
                    .frame(width: 22)
            }
        }
    }
}
