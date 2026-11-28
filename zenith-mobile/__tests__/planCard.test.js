import { planCardContent } from "../src/utils/planCard";
import { GLYPHS } from "../src/constants/glyphs";

const names = (content) => content.rows.map(row => row.name);

describe("planCardContent", () => {
  it("lists all five things PRO includes, with what they were before", () => {
    const content = planCardContent({ role: "PRO" });

    expect(content.title).toBe("You're on PRO");
    expect(names(content)).toEqual([
      "90 days of history", "Export sessions as CSV", "8 min of pause per session", "5 saved task templates", "Insights, last 30 days",
    ]);
    expect(content.rows[2].detail).toBe("up from 3");
  });

  it("lists what ELITE includes, without claiming more history than the server keeps", () => {
    const content = planCardContent({ role: "ELITE" });

    expect(names(content)).toContain("1 year of history");
    expect(names(content)).toContain("Insights, last 90 days");
    expect(names(content)).toContain("Instant Streak Shield refill");
    expect(JSON.stringify(content)).not.toMatch(/All-time/);
  });

  it("shows only what changes on an upgrade from PRO", () => {
    const content = planCardContent({ role: "ELITE", fromRole: "PRO" });

    expect(content.title).toBe("Upgraded to ELITE");
    expect(content.rows.map(row => row.glyph)).not.toContain("export");
    expect(content.rows.find(row => row.glyph === "pause").detail).toBe("was 8");
    expect(content.billing).toBe("Manage it any time in your Apple ID settings");
  });

  it("is quiet for a restore: names only, one button, nothing moves", () => {
    const content = planCardContent({ role: "PRO", source: "restore" });

    expect(content.title).toBe("PRO is on");
    expect(content.sub).toBe("Restored from your Apple ID");
    expect(content.rows.every(row => row.detail === "")).toBe(true);
    expect(content.primary.label).toBe("Done");
    expect(content.quiet).toBeNull();
    expect(content.still).toBe(true);
  });

  it("tells a restored plan how long it lasts, and that it renews", () => {
    const content = planCardContent({ role: "ELITE", source: "restore", endsAt: "2026-12-25T12:00:00Z", renews: true });

    expect(content.billing).toBe("You have ELITE until 25 December 2026. It then renews unless you cancel in your Apple ID settings");
  });

  it("says a cancelled plan will not renew", () => {
    const content = planCardContent({ role: "PRO", source: "restore", endsAt: "2026-12-25T12:00:00Z", renews: false });

    expect(content.billing).toBe("You have PRO until 25 December 2026. It will not renew");
  });

  it("says nothing about dates when Apple gave none, or one that cannot be read", () => {
    expect(planCardContent({ role: "PRO", source: "restore" }).billing).toBe("");
    expect(planCardContent({ role: "PRO", source: "restore", endsAt: "soon" }).billing).toBe("");
  });

  it("offers to start a session after a purchase", () => {
    const content = planCardContent({ role: "PRO" });

    expect(content.primary).toEqual({ label: "Start a session", action: "start" });
    expect(content.quiet).toEqual({ label: "Close", action: "close" });
  });

  it("offers only Done while a session is already running", () => {
    const content = planCardContent({ role: "PRO", sessionRunning: true });

    expect(content.primary.label).toBe("Done");
    expect(content.quiet).toBeNull();
  });

  it("never mentions a hidden feature, and every row has a drawing", () => {
    ["PRO", "ELITE"].forEach(role => {
      const content = planCardContent({ role });

      expect(JSON.stringify(content)).not.toMatch(/Weekly Recap|Leaderboard|Focus Together|—/);
      content.rows.forEach(row => expect(GLYPHS[row.glyph]).toBeDefined());
    });
  });
});
