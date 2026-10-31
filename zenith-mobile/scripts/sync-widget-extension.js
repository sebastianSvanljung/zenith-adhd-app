const fs = require("fs");
const path = require("path");

// Widget-Extension/ is the git-tracked source of truth for the widget's Swift
// code, but Xcode actually compiles ios/TamiroWidgets/ — there's no automated
// prebuild step keeping the two in sync (see scripts/sync-widget-module.js for
// the same problem on the main-app-target pod side). Forgetting this copy is
// what made the Live Activity pause bug look like a Swift/Codable issue for a
// full session when the real cause was Xcode compiling a stale file.
//
// Info.plist is deliberately excluded — ios/TamiroWidgets/Info.plist carries
// build-number/version metadata for the compiled target that Widget-Extension's
// copy doesn't (and shouldn't) have.
const SOURCE_DIR = path.join(__dirname, "..", "Widget-Extension");
const DEST_DIR = path.join(__dirname, "..", "ios", "TamiroWidgets");

// Module.swift is deliberately excluded — it's the main-app-target Expo Module
// (synced separately into node_modules/react-native-widget-extension/ios/ by
// sync-widget-module.js), not part of this WidgetKit extension target at all.
const SYNCED_FILES = [
  "Attributes.swift",
  "ZenithIconWidget.swift",
  "ZenithSessionLiveActivity.swift",
  "ZenithWidgetsBundle.swift",
];

function copyDirRecursive(source, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(sourcePath, destPath);
    } else {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

function filesDiffer(sourcePath, destPath) {
  if (!fs.existsSync(destPath)) return true;
  return !fs.readFileSync(sourcePath).equals(fs.readFileSync(destPath));
}

function syncWidgetExtension() {
  const newFiles = [];
  const updatedFiles = [];

  for (const fileName of SYNCED_FILES) {
    const sourcePath = path.join(SOURCE_DIR, fileName);
    if (!fs.existsSync(sourcePath)) continue; // e.g. Module.swift only exists for the app-target pod, not this target

    const destPath = path.join(DEST_DIR, fileName);
    const isNew = !fs.existsSync(destPath);
    if (filesDiffer(sourcePath, destPath)) {
      fs.copyFileSync(sourcePath, destPath);
      (isNew ? newFiles : updatedFiles).push(fileName);
    }
  }

  const assetsSource = path.join(SOURCE_DIR, "Assets.xcassets");
  const assetsDest = path.join(DEST_DIR, "Assets.xcassets");
  if (fs.existsSync(assetsSource)) {
    copyDirRecursive(assetsSource, assetsDest);
  }

  if (newFiles.length === 0 && updatedFiles.length === 0) {
    console.log("[sync-widget] ios/TamiroWidgets already up to date.");
    return;
  }

  if (updatedFiles.length > 0) {
    console.log(`[sync-widget] updated: ${updatedFiles.join(", ")}`);
  }

  if (newFiles.length > 0) {
    console.log(`[sync-widget] copied NEW file(s): ${newFiles.join(", ")}`);
    console.log(
      "[sync-widget] Xcode won't compile these until they're added to the target manually:\n" +
      "  1. Open Tamiro.xcworkspace, right-click TamiroWidgets group -> Add Files to \"Tamiro\"...\n" +
      "  2. Select the new file(s) under ios/TamiroWidgets/, uncheck \"Copy items if needed\"\n" +
      "     (they're already there), check the TamiroWidgets target membership.\n" +
      "  3. This adds the required PBXBuildFile + PBXFileReference + group + Sources-phase\n" +
      "     entries to project.pbxproj for you — commit that diff alongside the new file."
    );
  }
}

syncWidgetExtension();
