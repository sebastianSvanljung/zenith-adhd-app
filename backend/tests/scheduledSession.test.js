// These rules live in the mobile app, but they are plain CommonJS functions with no
// React in them, and the mobile app has no test runner of its own yet. So the
// backend's Jest, which CI already runs, loads and tests them directly.
const {
  DASHBOARD_LEAD_MINUTES, AUTO_START_WINDOW_SECONDS,
  clockOffsetMs, pickDashboardSession, isStartOpen, findStartLock, shouldAutoStart, canReroll, hasPassed,
  formatCountdown,
} = require("../../zenith-mobile/src/utils/scheduledSession.js");

const MINUTE = 60 * 1000;
const SECOND = 1000;
const START = Date.parse("2026-09-20T11:08:00.000Z");

const session = (overrides = {}) => ({
  id: 1,
  status: "ACCEPTED",
  scheduledAt: new Date(START).toISOString(),
  graceMinutes: 10,
  earlyStartMinutes: 0,
  selfTaskId: null,
  partnerTaskId: null,
  rerollsLeft: 3,
  rerollCutoffMinutes: 2,
  startLockMinutes: 5,
  ...overrides,
});

describe("clockOffsetMs", () => {
  it("measures how far the server is ahead, using the middle of the request", () => {
    // The request left at 1000 ms and the answer arrived at 1200 ms, so the server
    // read its clock around 1100 ms on the phone's clock. It said 4 minutes later.
    const offset = clockOffsetMs({
      serverNow: new Date(1100 + 4 * MINUTE).toISOString(),
      requestSentAtMs: 1000,
      responseReceivedAtMs: 1200,
    });
    expect(offset).toBe(4 * MINUTE);
  });

  // The case this exists for: a phone 4 minutes fast, sessions at 11:08 real time.
  it("puts a phone that runs fast back on server time", () => {
    const realNow = START - 30 * SECOND;
    const phoneNow = realNow + 4 * MINUTE;
    const offset = clockOffsetMs({
      serverNow: new Date(realNow).toISOString(),
      requestSentAtMs: phoneNow,
      responseReceivedAtMs: phoneNow,
    });
    expect(phoneNow + offset).toBe(realNow);
  });

  it("is zero when the server's time is missing or not a date", () => {
    expect(clockOffsetMs({ serverNow: undefined, requestSentAtMs: 1, responseReceivedAtMs: 2 })).toBe(0);
    expect(clockOffsetMs({ serverNow: "garbage", requestSentAtMs: 1, responseReceivedAtMs: 2 })).toBe(0);
  });
});

describe("pickDashboardSession: when the card shows", () => {
  const lead = DASHBOARD_LEAD_MINUTES * MINUTE;

  it("shows nothing until it is almost time", () => {
    expect(pickDashboardSession([session()], START - lead - 1)).toBeNull();
    expect(pickDashboardSession([session()], START - 2 * 60 * MINUTE)).toBeNull();
  });

  it("shows the session from 15 minutes before the start", () => {
    expect(pickDashboardSession([session()], START - lead)).toMatchObject({ id: 1 });
  });

  it("keeps showing it through the start and the grace period, then stops", () => {
    expect(pickDashboardSession([session()], START)).toMatchObject({ id: 1 });
    expect(pickDashboardSession([session()], START + 10 * MINUTE)).toMatchObject({ id: 1 });
    expect(pickDashboardSession([session()], START + 10 * MINUTE + 1)).toBeNull();
  });

  it("ignores an invite that hasn't been accepted", () => {
    expect(pickDashboardSession([session({ status: "PENDING" })], START)).toBeNull();
  });

  it("stops showing it once this person has started", () => {
    expect(pickDashboardSession([session({ selfTaskId: 300 })], START)).toBeNull();
  });

  it("still shows it when only the partner has started", () => {
    expect(pickDashboardSession([session({ partnerTaskId: 301 })], START)).toMatchObject({ id: 1 });
  });

  it("picks the earlier of two that overlap", () => {
    const later = session({ id: 2, scheduledAt: new Date(START + 5 * MINUTE).toISOString() });
    expect(pickDashboardSession([later, session()], START)).toMatchObject({ id: 1 });
  });

  it("returns null for no sessions at all", () => {
    expect(pickDashboardSession([], START)).toBeNull();
  });
});

describe("isStartOpen", () => {
  it("opens exactly at the start time", () => {
    expect(isStartOpen(session(), START - 1)).toBe(false);
    expect(isStartOpen(session(), START)).toBe(true);
  });

  it("would open earlier if the server allowed it", () => {
    expect(isStartOpen(session({ earlyStartMinutes: 2 }), START - 2 * MINUTE)).toBe(true);
  });
});

describe("findStartLock: when starting your own session is blocked", () => {
  it("is not blocked earlier than 5 minutes before the start", () => {
    expect(findStartLock([session()], START - 5 * MINUTE - 1)).toBeNull();
    expect(findStartLock([session()], START - 30 * MINUTE)).toBeNull();
  });

  it("is blocked from 5 minutes before the start", () => {
    expect(findStartLock([session()], START - 5 * MINUTE)).toMatchObject({ id: 1 });
    expect(findStartLock([session()], START - 1)).toMatchObject({ id: 1 });
  });

  // The same edge the server uses: it counts sessions with scheduled_at > NOW().
  it("is free again from the start time, and stays free through the grace period", () => {
    expect(findStartLock([session()], START)).toBeNull();
    expect(findStartLock([session()], START + 3 * MINUTE)).toBeNull();
    expect(findStartLock([session()], START + 10 * MINUTE)).toBeNull();
  });

  it("is free once this person has started it", () => {
    expect(findStartLock([session({ selfTaskId: 300 })], START - MINUTE)).toBeNull();
  });

  it("stays blocked when only the partner has started", () => {
    expect(findStartLock([session({ partnerTaskId: 301 })], START - MINUTE)).toMatchObject({ id: 1 });
  });

  it("ignores an invite that hasn't been accepted", () => {
    expect(findStartLock([session({ status: "PENDING" })], START - MINUTE)).toBeNull();
  });

  it("is not blocked with no sessions at all", () => {
    expect(findStartLock([], START)).toBeNull();
  });
});

describe("shouldAutoStart: when a session starts by itself", () => {
  const ready = () => ({
    session: session(),
    nowMs: START,
    autoStartEnabled: true,
    appIsActive: true,
    hasActiveTask: false,
    paused: false,
    skippedIds: [],
    attemptedIds: new Set(),
  });

  it("starts at the start time when everything is fine", () => {
    expect(shouldAutoStart(ready())).toBe(true);
  });

  it("does not start before the start time", () => {
    expect(shouldAutoStart({ ...ready(), nowMs: START - 1 })).toBe(false);
    expect(shouldAutoStart({ ...ready(), nowMs: START - 10 * MINUTE })).toBe(false);
  });

  it("starts up to 30 seconds late, for a slow tick or a phone woken by the notification", () => {
    expect(shouldAutoStart({ ...ready(), nowMs: START + AUTO_START_WINDOW_SECONDS * SECOND })).toBe(true);
  });

  // Opening the app minutes later must not start a staked session out of nowhere.
  it("does not start once that window has passed", () => {
    expect(shouldAutoStart({ ...ready(), nowMs: START + AUTO_START_WINDOW_SECONDS * SECOND + 1 })).toBe(false);
    expect(shouldAutoStart({ ...ready(), nowMs: START + 5 * MINUTE })).toBe(false);
  });

  it("does not start when the server has switched it off", () => {
    expect(shouldAutoStart({ ...ready(), autoStartEnabled: false })).toBe(false);
    expect(shouldAutoStart({ ...ready(), autoStartEnabled: undefined })).toBe(false); // an older server that doesn't say
  });

  it("does not start when the app isn't in front of the person", () => {
    expect(shouldAutoStart({ ...ready(), appIsActive: false })).toBe(false);
  });

  it("does not start while another session is running", () => {
    expect(shouldAutoStart({ ...ready(), hasActiveTask: true })).toBe(false);
  });

  it("does not start while onboarding or What's New is on screen", () => {
    expect(shouldAutoStart({ ...ready(), paused: true })).toBe(false);
  });

  it("does not start after the person said not now", () => {
    expect(shouldAutoStart({ ...ready(), skippedIds: [1] })).toBe(false);
    expect(shouldAutoStart({ ...ready(), skippedIds: [2] })).toBe(true); // a different session
  });

  it("only ever tries once", () => {
    expect(shouldAutoStart({ ...ready(), attemptedIds: new Set([1]) })).toBe(false);
  });

  it("does not start a session that was already started or never accepted", () => {
    expect(shouldAutoStart({ ...ready(), session: session({ selfTaskId: 300 }) })).toBe(false);
    expect(shouldAutoStart({ ...ready(), session: session({ status: "PENDING" }) })).toBe(false);
  });

  it("does nothing when there is no session", () => {
    expect(shouldAutoStart({ ...ready(), session: null })).toBe(false);
  });
});

describe("canReroll", () => {
  it("allows it well before the start", () => {
    expect(canReroll(session(), START - 10 * MINUTE)).toBe(true);
  });

  it("locks 2 minutes before the start", () => {
    expect(canReroll(session(), START - 2 * MINUTE - 1)).toBe(true);
    expect(canReroll(session(), START - 2 * MINUTE)).toBe(false);
    expect(canReroll(session(), START)).toBe(false);
  });

  it("stops when the re-rolls are used up", () => {
    expect(canReroll(session({ rerollsLeft: 0 }), START - 10 * MINUTE)).toBe(false);
  });

  it("stops once either person has started", () => {
    expect(canReroll(session({ selfTaskId: 300 }), START - 10 * MINUTE)).toBe(false);
    expect(canReroll(session({ partnerTaskId: 301 }), START - 10 * MINUTE)).toBe(false);
  });
});

describe("hasPassed", () => {
  it("becomes true once the grace period is over", () => {
    expect(hasPassed(session(), START + 10 * MINUTE)).toBe(false);
    expect(hasPassed(session(), START + 10 * MINUTE + 1)).toBe(true);
  });
});

describe("formatCountdown", () => {
  it.each([
    [272000, "4:32"],
    [61000, "1:01"],
    [9000, "0:09"],
    [0, "0:00"],
    [-5000, "0:00"],
  ])("turns %i ms into %s", (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});
