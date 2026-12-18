const { presenceMap, setPresencePaused } = require("../lib/realtime.js");

// setPresencePaused mutates the shared presenceMap directly, so each test
// clears it first — same isolation concern as any other shared-module-state
// test, there's no per-test instance to construct fresh.
beforeEach(() => {
  presenceMap.clear();
});

describe("setPresencePaused", () => {
  it("marks an existing entry as paused and returns true", () => {
    presenceMap.set("user_1", { sessionId: "abc", skillName: "Resolve", duration: 30, startedAt: "now", tier: 0 });

    const result = setPresencePaused("user_1", true);

    expect(result).toBe(true);
    expect(presenceMap.get("user_1").paused).toBe(true);
  });

  it("unpauses an entry", () => {
    presenceMap.set("user_1", { sessionId: "abc", skillName: "Resolve", duration: 30, startedAt: "now", tier: 0, paused: true });

    setPresencePaused("user_1", false);

    expect(presenceMap.get("user_1").paused).toBe(false);
  });

  it("does nothing and returns false when the user has no presence entry", () => {
    const result = setPresencePaused("nobody", true);

    expect(result).toBe(false);
    expect(presenceMap.has("nobody")).toBe(false);
  });

  it("does not affect other users' entries", () => {
    presenceMap.set("user_1", { sessionId: "a", skillName: "Resolve", duration: 30, startedAt: "now", tier: 0 });
    presenceMap.set("user_2", { sessionId: "b", skillName: "Vitality", duration: 15, startedAt: "now", tier: 1 });

    setPresencePaused("user_1", true);

    expect(presenceMap.get("user_1").paused).toBe(true);
    expect(presenceMap.get("user_2").paused).toBeUndefined();
  });
});
