import WidgetKit
import SwiftUI

// A separate widget from ZenithStreakWidget — this one carries no data at all,
// it's just the Tamiro mark sitting on the Lock Screen as a quiet reminder the
// app exists, the same pattern several other apps use for a plain icon widget.
// Drawn as a vector glyph rather than the app's raster icon file: that PNG has
// an opaque background baked in (no alpha channel), and Lock Screen widgets
// render in a single system-applied tint via widgetAccentable() — an opaque
// full-color image would just show as a solid tinted square, not a shape. A
// bold "T" Text view reproduces the app icon's own letterform (its aurora
// colors are irrelevant here — the monochrome tint strips any color regardless,
// only the glyph's silhouette needs to read), and tints correctly since Text
// is a real tintable shape the same way the old bars were.
struct TamiroMark: View {
    var body: some View {
        Text("T")
            .font(.system(size: 22, weight: .heavy, design: .rounded))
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
        .description("A quick reminder Tamiro is here — tap to jump back in.")
        .supportedFamilies([.accessoryCircular])
    }
}

#Preview("Tamiro Icon", as: .accessoryCircular) {
    ZenithIconWidget()
} timeline: {
    IconEntry(date: Date())
}
