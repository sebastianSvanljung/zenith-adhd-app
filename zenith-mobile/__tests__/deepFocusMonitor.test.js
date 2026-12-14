import fs from "fs";
import path from "path";

// Swift is only compiled during an iOS build, so the mistakes that would still build, or
// would waste a build, are checked here.

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const shared = read("modules", "deep-focus", "ios", "DeepFocusShared.swift");
const extension = read("ios", "DeepFocusMonitor", "DeepFocusMonitorExtension.swift");
const project = read("ios", "Tamiro.xcodeproj", "project.pbxproj");

describe("the Deep Focus monitor extension", () => {
  it("compiles the same shared file as the app, so both use the same stored names", () => {
    expect(project).toContain('path = "../../modules/deep-focus/ios/DeepFocusShared.swift"');
    expect(project).toContain("DeepFocusShared.swift in Sources");
  });

  it("has Screen Time access and the app's shared group", () => {
    const entitlements = read("ios", "DeepFocusMonitor", "DeepFocusMonitor.entitlements");
    const appGroup = shared.match(/UserDefaults\(suiteName: "([^"]+)"\)/)?.[1];

    expect(appGroup).toBeDefined();
    expect(entitlements).toContain("com.apple.developer.family-controls");
    expect(entitlements).toContain(appGroup);
  });

  it("names a class that exists", () => {
    const plist = read("ios", "DeepFocusMonitor", "Info.plist");
    const className = plist.match(/\$\(PRODUCT_MODULE_NAME\)\.(\w+)/)?.[1];

    expect(plist).toContain("com.apple.deviceactivity.monitor-extension");
    expect(extension).toContain(`class ${className}: DeviceActivityMonitor`);
  });

  it("is built and embedded as part of the app", () => {
    expect(project).toContain("DeepFocusMonitor.appex in Embed Foundation Extensions");
    expect(project).toContain("PRODUCT_BUNDLE_IDENTIFIER = org.zenithapp.mobile.DeepFocusMonitor;");
  });
});
