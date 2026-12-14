import { planDeepFocus } from "../src/utils/deepFocusPlan";

const NOW = Date.parse("2026-12-07T10:00:00.000Z");
const MINUTE = 60 * 1000;
const at = (minutesFromNow) => new Date(NOW + minutesFromNow * MINUTE).toISOString();

const record = { sessionId: "7", turnedOff: false };
const running = { id: 7, deadline: at(30), paused_at: null, pause_seconds_used: 0 };

const plan = (overrides) => planDeepFocus({ record, contracts: [running], maxPauseSeconds: 180, now: NOW, ...overrides });

describe("planDeepFocus", () => {
  it("blocks until the deadline while the session runs", () => {
    expect(plan()).toEqual({ action: "block", until: NOW + 30 * MINUTE });
  });

  it("finds its own session even when another one is listed first", () => {
    const other = { id: 8, deadline: at(5) };
    expect(plan({ contracts: [other, running] })).toEqual({ action: "block", until: NOW + 30 * MINUTE });
  });

  it("ends when its session is gone, or Deep Focus was never turned on", () => {
    expect(plan({ contracts: [] })).toEqual({ action: "end" });
    expect(plan({ contracts: [{ ...running, id: 8 }] })).toEqual({ action: "end" });
    expect(plan({ record: null })).toEqual({ action: "end" });
  });

  it("stays open after being turned off, without ending", () => {
    expect(plan({ record: { sessionId: "7", turnedOff: true } })).toEqual({ action: "open" });
  });

  it("opens once the deadline has passed or cannot be read", () => {
    expect(plan({ contracts: [{ ...running, deadline: at(-1) }] })).toEqual({ action: "open" });
    expect(plan({ contracts: [{ ...running, deadline: undefined }] })).toEqual({ action: "open" });
  });

  it("opens for a pause and plans the re-block from what is left of the allowance", () => {
    const paused = { ...running, paused_at: at(-1), pause_seconds_used: 60 };
    // 2 of 3 minutes were left when the pause began, 1 minute ago.
    expect(plan({ contracts: [paused] })).toEqual({
      action: "pause",
      reblockAt: NOW + 1 * MINUTE,
      until: NOW + 32 * MINUTE,
    });
  });

  it("blocks again when the pause has run out but the session was not resumed", () => {
    const paused = { ...running, paused_at: at(-10) };
    expect(plan({ contracts: [paused] })).toEqual({ action: "block", until: NOW + 33 * MINUTE });
  });

  it("stays open when a forgotten pause is already past the session's end", () => {
    const longGone = { ...running, deadline: at(-60), paused_at: at(-90) };
    expect(plan({ contracts: [longGone] })).toEqual({ action: "open" });
  });
});
