import fs from "fs";
import path from "path";
import { SKILL_COLORS } from "../src/constants/colors";
import { SKILLS } from "../src/constants/skills";

const { buildAssets, assetName } = require("../scripts/generate-widget-glyphs");

// The widget is Swift, which nothing here can compile. These check what can silently drift:
// the copies Xcode builds, and the values the widget repeats from the app and the server.

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8").replace(/\r\n/g, "\n");
const liveActivity = read("Widget-Extension", "ZenithSessionLiveActivity.swift");

describe("widget assets", () => {
  const assets = buildAssets();

  it.each(["Widget-Extension", path.join("ios", "TamiroWidgets")])("are up to date in %s", (folder) => {
    for (const [file, contents] of Object.entries(assets)) {
      expect(read(folder, "Assets.xcassets", file)).toBe(contents);
    }
  });

  it("hold a glyph for every skill", () => {
    for (const skill of SKILLS) {
      expect(Object.keys(assets)).toContain(`${assetName(skill)}.imageset/${assetName(skill)}.svg`);
    }
  });
});

describe("widget Swift files", () => {
  it.each(["Attributes.swift", "ZenithIconWidget.swift", "ZenithSessionLiveActivity.swift", "ZenithWidgetsBundle.swift"])(
    "%s is the same in the folder Xcode builds", (file) => {
      expect(read("ios", "TamiroWidgets", file)).toBe(read("Widget-Extension", file));
    });

  it("uses the app's skill colours", () => {
    const inWidget = Object.fromEntries(
      [...liveActivity.matchAll(/"([A-Z ]+)": RGB\(0x([0-9a-f]{6})\)/g)].map(match => [match[1], `#${match[2]}`]),
    );

    expect(inWidget).toEqual(SKILL_COLORS);
  });

  it("promises the same time to collect as the server gives", () => {
    const server = read("..", "backend", "cron", "sessionExpiry.js");
    const widgetMinutes = liveActivity.match(/collectWindowMinutes: Double = (\d+)/)[1];

    expect(server).toContain(`deadline < NOW() - INTERVAL '${widgetMinutes} minutes'`);
  });

  it("keeps the T on the Lock Screen widget and out of the Live Activity", () => {
    expect(read("Widget-Extension", "ZenithIconWidget.swift")).toContain(`Image("mark-t")`);
    expect(liveActivity).not.toContain("mark-t");
  });

  it("never builds a timer range from the current time", () => {
    expect(liveActivity).not.toContain("Date()...");
  });
});
