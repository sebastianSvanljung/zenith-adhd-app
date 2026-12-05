import fs from "fs";
import path from "path";
import { LATEST_WHATS_NEW_VERSION } from "../src/constants/whatsNew";

// The ios/ folder is checked in and never regenerated from app.json, so a version bump has to
// be made in both places. Building with them apart ships the old number.

const appConfig = require("../app.json");
const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");
const version = appConfig.expo.version;

function shortVersionIn(plist) {
  return plist.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
}

describe("the release version", () => {
  it.each([["the app", "Tamiro"], ["the widgets", "TamiroWidgets"], ["the Deep Focus extension", "DeepFocusMonitor"]])("is the same in %s Info.plist as in app.json", (name, folder) => {
    expect(shortVersionIn(read("ios", folder, "Info.plist"))).toBe(version);
  });

  it("is the same in the extensions' build settings", () => {
    const marketingVersions = [...read("ios", "Tamiro.xcodeproj", "project.pbxproj").matchAll(/MARKETING_VERSION = (\d+\.\d+\.\d+);/g)];

    expect(marketingVersions.length).toBeGreaterThan(0);
    marketingVersions.forEach(match => expect(match[1]).toBe(version));
  });

  it("has release notes in the app and on the website, and a What's New card", () => {
    expect(read("src", "screens", "ReleaseNotesScreen.js")).toContain(`version: "${version}"`);
    expect(read("..", "website-react", "src", "data", "changelog.js")).toContain(`version: "${version}"`);
    expect(LATEST_WHATS_NEW_VERSION).toBe(version);
  });
});
