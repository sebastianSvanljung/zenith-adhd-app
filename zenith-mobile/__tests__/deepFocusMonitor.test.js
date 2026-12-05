import fs from "fs";
import path from "path";

// Tamiro and its monitor extension are separate programs that only agree through strings.
// A mismatch builds fine and leaves apps blocked, so the strings are checked here.

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const appModule = read("modules", "deep-focus", "ios", "DeepFocusModule.swift");
const extension = read("ios", "DeepFocusMonitor", "DeepFocusMonitorExtension.swift");

const stringConstant = (source, name) => source.match(new RegExp(`let ${name} = "([^"]+)"`))?.[1];

describe("the Deep Focus monitor extension", () => {
  it.each(["appGroupIdentifier", "unblockAtKey", "logKey"])("uses the same %s as the app", name => {
    expect(stringConstant(extension, name)).toBeDefined();
    expect(stringConstant(extension, name)).toBe(stringConstant(appModule, name));
  });

  it("has Screen Time access and the app's shared group", () => {
    const entitlements = read("ios", "DeepFocusMonitor", "DeepFocusMonitor.entitlements");

    expect(entitlements).toContain("com.apple.developer.family-controls");
    expect(entitlements).toContain(stringConstant(appModule, "appGroupIdentifier"));
  });

  it("names a class that exists", () => {
    const plist = read("ios", "DeepFocusMonitor", "Info.plist");
    const className = plist.match(/\$\(PRODUCT_MODULE_NAME\)\.(\w+)/)?.[1];

    expect(plist).toContain("com.apple.deviceactivity.monitor-extension");
    expect(extension).toContain(`class ${className}: DeviceActivityMonitor`);
  });

  it("is built and embedded as part of the app", () => {
    const project = read("ios", "Tamiro.xcodeproj", "project.pbxproj");

    expect(project).toContain("DeepFocusMonitor.appex in Embed Foundation Extensions");
    expect(project).toContain("PRODUCT_BUNDLE_IDENTIFIER = org.zenithapp.mobile.DeepFocusMonitor;");
  });
});
