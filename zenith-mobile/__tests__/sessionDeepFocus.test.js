import { getSessionDeepFocus } from "../src/utils/sessionDeepFocus";
import { sessionEndWarning } from "../src/utils/sessionEndWarning";

const row = (changes) => getSessionDeepFocus({
  record:      { sessionId: "7", turnedOff: false },
  sessionId:   7,
  isPaused:    false,
  access:      "approved",
  counts:      { apps: 3, categories: 1, websites: 0 },
  blockFailed: false,
  ...changes,
});

describe("getSessionDeepFocus", () => {
  it("shows nothing for a session without Deep Focus", () => {
    expect(row({ record: null })).toBeNull();
    expect(row({ record: { sessionId: "6", turnedOff: false } })).toBeNull();
  });

  it("says what is closed", () => {
    expect(row({})).toEqual({ state: "closed", text: "3 apps, 1 category closed", action: "Turn off" });
  });

  it("never says closed when the apps are open", () => {
    expect(row({ record: { sessionId: "7", turnedOff: true } }).state).toBe("off");
    expect(row({ access: "denied" }).state).toBe("noAccess");
    expect(row({ counts: { apps: 0, categories: 0, websites: 0 } }).state).toBe("nothingChosen");
    expect(row({ isPaused: true }).state).toBe("paused");
    expect(row({ blockFailed: true }).state).toBe("failed");
  });

  it("does not offer to turn blocking on during a pause", () => {
    expect(row({ record: { sessionId: "7", turnedOff: true }, isPaused: true }).action).toBeNull();
  });
});

describe("sessionEndWarning", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  const started = secondsAgo => new Date(now - secondsAgo * 1000).toISOString();
  const warning = changes => sessionEndWarning({ createdAt: started(300), streak: 12, hasShield: false, now, ...changes });

  it("names what ending costs", () => {
    expect(warning({})).toBe("No XP or credits for this one, and your 12-day streak resets.");
    expect(warning({ hasShield: true })).toBe("No XP or credits for this one. Your Streak Shield covers your streak.");
    expect(warning({ streak: 0 })).toBe("No XP or credits for this one.");
  });

  it("says nothing is lost only in the first seconds", () => {
    expect(warning({ createdAt: started(20) })).toBe("You only just started, nothing is lost.");
    expect(warning({ createdAt: started(55) })).toContain("streak resets");
  });
});
