import WidgetKit
import SwiftUI

// The app icon's T on the Lock Screen, a quiet way back into the app. iOS draws this
// widget in its own single tint, so only the shape and its size are ours to choose.
struct TamiroMark: View {
    private static let widthShare: CGFloat = 0.70
    private static let aspect: CGFloat = 500.0 / 560.0
    // Lowers the T a little so it looks centred: its weight sits in the top bar.
    private static let opticalDrop: CGFloat = 0.051

    var body: some View {
        GeometryReader { proxy in
            let width = min(proxy.size.width, proxy.size.height) * Self.widthShare
            Image("mark-t")
                .resizable()
                .frame(width: width, height: width * Self.aspect)
                .position(x: proxy.size.width / 2, y: proxy.size.height / 2 + width * Self.opticalDrop)
        }
    }
}

struct IconEntry: TimelineEntry {
    let date: Date
}

struct IconTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> IconEntry {
        IconEntry(date: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (IconEntry) -> Void) {
        completion(IconEntry(date: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<IconEntry>) -> Void) {
        // Nothing dynamic to show, so one entry that never refreshes.
        let timeline = Timeline(entries: [IconEntry(date: Date())], policy: .never)
        completion(timeline)
    }
}

// kind stays "ZenithIconWidget" (and the struct name below does too) even
// though the brand is Tamiro now — iOS tracks an already-added Lock Screen
// widget by this identifier, so changing it would silently drop the widget
// for anyone who already placed it, rather than just relabeling it.
struct ZenithIconWidget: Widget {
    let kind: String = "ZenithIconWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: IconTimelineProvider()) { _ in
            ZStack {
                AccessoryWidgetBackground()
                TamiroMark()
                    .widgetAccentable()
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Tamiro")
            .containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Tamiro")
        .description("Open Tamiro from your Lock Screen")
        .supportedFamilies([.accessoryCircular])
    }
}

#Preview("Tamiro Icon", as: .accessoryCircular) {
    ZenithIconWidget()
} timeline: {
    IconEntry(date: Date())
}
