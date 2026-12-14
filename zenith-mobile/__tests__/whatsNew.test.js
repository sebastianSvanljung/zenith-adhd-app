import { WHATS_NEW_RELEASES, LATEST_WHATS_NEW_VERSION, compareVersions, whatsNewFor } from "../src/constants/whatsNew";

const appConfig = require("../app.json");
const { GLYPHS } = require("../src/constants/glyphs");

// The popup that greets people after an update. These checks protect against the
// ways a release can go wrong without anything failing loudly: shipping a version
// with no notes, a typo'd icon name that breaks the popup on launch, or an entry
// added in the wrong place so nobody sees it.
describe("the What's New releases", () => {
  it("has notes for the version this build is, so an update is never announced with nothing", () => {
    expect(LATEST_WHATS_NEW_VERSION).toBe(appConfig.expo.version);
  });

  it("lists releases oldest first, each version once, so the newest is always last", () => {
    for (let index = 1; index < WHATS_NEW_RELEASES.length; index++) {
      const older = WHATS_NEW_RELEASES[index - 1].version;
      const newer = WHATS_NEW_RELEASES[index].version;
      expect(compareVersions(newer, older)).toBeGreaterThan(0);
    }
  });

  it("gives every release a headline and at least one point", () => {
    for (const release of WHATS_NEW_RELEASES) {
      expect(release.title.length).toBeGreaterThan(0);
      expect(release.points.length).toBeGreaterThan(0);
    }
  });

  it("names only drawings that exist, so no line is left without its picture", () => {
    for (const release of WHATS_NEW_RELEASES) {
      for (const point of release.points) {
        expect(GLYPHS[point.glyph]).toBeDefined();
      }
    }
  });

  it("uses no em dash in any line", () => {
    expect(JSON.stringify(WHATS_NEW_RELEASES)).not.toMatch(/—/);
  });

  // Almost nobody reads a long launch popup, so the newest release is held to a few
  // short lines: the full list lives in Release Notes, which keeps everything.
  it("keeps the newest release to three short lines, since people skim it on launch", () => {
    const newest = WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1];

    expect(newest.points.length).toBeLessThanOrEqual(3);
    for (const point of newest.points) {
      expect(point.text.length).toBeLessThanOrEqual(40);
    }
  });
});

describe("who is shown which release", () => {
  it("shows someone on the previous version the newest release, with nothing earlier", () => {
    const previous = WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 2].version;
    const news = whatsNewFor(previous);

    expect(news.release.version).toBe(LATEST_WHATS_NEW_VERSION);
    expect(news.missedCount).toBe(0);
  });

  it("shows someone who skipped versions only the newest, and counts the others", () => {
    const news = whatsNewFor("1.5.0");

    expect(news.release.version).toBe(LATEST_WHATS_NEW_VERSION);
    expect(news.missedCount).toBe(WHATS_NEW_RELEASES.length - 1);
  });

  it("shows someone who has already seen the newest release nothing", () => {
    expect(whatsNewFor(LATEST_WHATS_NEW_VERSION)).toBeNull();
  });

  it("shows only the newest release when there is no record, such as after a reinstall", () => {
    expect(whatsNewFor(null)).toEqual({ release: WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1], missedCount: 0 });
  });
});

describe("compareVersions", () => {
  it("compares number by number, so 1.10.0 is newer than 1.9.0", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
  });

  it("treats a missing part as zero", () => {
    expect(compareVersions("1.7", "1.7.0")).toBe(0);
  });
});
