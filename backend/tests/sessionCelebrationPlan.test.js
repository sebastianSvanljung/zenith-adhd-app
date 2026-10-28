const { planSessionCelebrations } = require("../../zenith-mobile/src/utils/sessionCelebrationPlan.js");

const MILESTONE = { days: 7, credits_earned: 500, loot: null, shield_unlocked: false };

function plan(overrides = {}) {
  return planSessionCelebrations({
    skillHit99: false, leveledUp: false, milestone: null,
    streakIncreased: false, hasOverlap: false,
    ...overrides,
  });
}

// This is the exact bug the fix is for: a session that both levels you up and
// bumps your streak (on an ordinary day, not a 7/14/30-day milestone) used to
// fire the full-screen level-up modal and the streak toast in the same tick.
describe("planSessionCelebrations — the level-up + streak collision", () => {
  it("defers the streak toast behind a plain level-up modal instead of firing both at once", () => {
    const result = plan({ leveledUp: true, streakIncreased: true });

    expect(result.levelModal).toBe("totalLevelUp");
    expect(result.streakToast).toEqual({ deferred: true });
  });

  it("defers the streak toast behind a skill99 modal too", () => {
    const result = plan({ skillHit99: true, streakIncreased: true });

    expect(result.levelModal).toBe("skill99");
    expect(result.streakToast).toEqual({ deferred: true });
  });

  it("shows the streak toast immediately when nothing else is celebrating", () => {
    const result = plan({ streakIncreased: true });

    expect(result.levelModal).toBeNull();
    expect(result.streakToast).toEqual({ deferred: false });
  });

  it("skips the streak toast entirely when a milestone modal already covers the streak news", () => {
    const result = plan({ streakIncreased: true, milestone: MILESTONE });

    expect(result.streakToast).toBeNull();
  });
});

describe("planSessionCelebrations — level modal selection", () => {
  it("prefers skill99 over a plain level-up when both are somehow true", () => {
    expect(plan({ skillHit99: true, leveledUp: true }).levelModal).toBe("skill99");
  });

  it("is null when neither happened", () => {
    expect(plan().levelModal).toBeNull();
  });
});

describe("planSessionCelebrations — milestone queuing", () => {
  it("queues the milestone behind a level-up modal instead of showing both at once", () => {
    const result = plan({ leveledUp: true, milestone: MILESTONE });

    expect(result.milestone).toEqual({ queued: true });
  });

  it("shows the milestone immediately when there's no level-up modal to wait for", () => {
    const result = plan({ milestone: MILESTONE });

    expect(result.milestone).toEqual({ queued: false });
  });
});

describe("planSessionCelebrations — overlap toast", () => {
  it("defers behind a level-up modal", () => {
    expect(plan({ leveledUp: true, hasOverlap: true }).overlapToast).toEqual({ deferred: true });
  });

  it("defers behind a milestone modal", () => {
    expect(plan({ milestone: MILESTONE, hasOverlap: true }).overlapToast).toEqual({ deferred: true });
  });

  it("fires immediately when nothing else is showing", () => {
    expect(plan({ hasOverlap: true }).overlapToast).toEqual({ deferred: false });
  });

  it("is null when there was no overlap", () => {
    expect(plan().overlapToast).toBeNull();
  });
});

// The session that started this fix: level up, streak increments, AND the
// window overlapped another session, all at once. Every popup must come from
// somewhere different — nothing should collide.
describe("planSessionCelebrations — everything happening at once", () => {
  it("shows one modal immediately and defers both toasts behind it", () => {
    const result = plan({ leveledUp: true, streakIncreased: true, hasOverlap: true });

    expect(result.levelModal).toBe("totalLevelUp");
    expect(result.streakToast).toEqual({ deferred: true });
    expect(result.overlapToast).toEqual({ deferred: true });
  });
});
