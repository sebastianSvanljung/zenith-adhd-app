import { milestonePlanFor } from "../src/utils/milestonePlan";
import { MILESTONE_LOOK, MILESTONE_DAYS, SHIELD_BACK_LOOK } from "../src/constants/milestoneLook";

const day = (days, extra = {}) => ({ days, credits_earned: 150, loot: null, shield_unlocked: false, ...extra });

describe("milestone look table", () => {
  it("has the five days the server pays milestones on", () => {
    expect(MILESTONE_DAYS).toEqual([7, 14, 30, 60, 100]);
  });

  it("numbers them 1 to 5 in order", () => {
    expect(MILESTONE_DAYS.map(days => MILESTONE_LOOK[days].ordinal)).toEqual([1, 2, 3, 4, 5]);
  });

  it("climbs: each day has a bigger disc, a fuller card and a longer charge than the one before", () => {
    for (let index = 1; index < MILESTONE_DAYS.length; index++) {
      const below = MILESTONE_LOOK[MILESTONE_DAYS[index - 1]];
      const here  = MILESTONE_LOOK[MILESTONE_DAYS[index]];
      expect(here.footprint).toBeGreaterThanOrEqual(below.footprint);
      expect(here.tint).toBeGreaterThan(below.tint);
      expect(here.chargeMs).toBeGreaterThan(below.chargeMs);
      expect(here.haptics.length).toBeGreaterThanOrEqual(below.haptics.length);
    }
  });

  it("grows the flame with every milestone", () => {
    const shares = MILESTONE_DAYS.map(days => MILESTONE_LOOK[days].flameShare);

    expect(shares).toEqual([...shares].sort((first, second) => first - second));
    expect(new Set(shares).size).toBe(shares.length);
  });

  it("keeps gold for day 100 only", () => {
    for (const days of MILESTONE_DAYS.filter(value => value < 100)) {
      const look = MILESTONE_LOOK[days];
      expect(look.goldSparks).toBe(false);
      expect(look.sparkles).toBeNull();
      expect(look.underline).toBe(false);
      expect(look.decoration.outerRim).not.toBe("gold");
    }
    expect(MILESTONE_LOOK[100].decoration.outerRim).toBe("gold");
  });

  it("keeps every haptic tap at least 90 ms from the one before it", () => {
    for (const look of [...Object.values(MILESTONE_LOOK), SHIELD_BACK_LOOK]) {
      const times = look.haptics.map(tap => tap.at).sort((first, second) => first - second);
      for (let index = 1; index < times.length; index++) {
        expect(times[index] - times[index - 1]).toBeGreaterThanOrEqual(90);
      }
    }
  });

  it("keeps ring flights inside the 340 point card", () => {
    for (const look of Object.values(MILESTONE_LOOK)) {
      expect(Math.max(...look.rings.map(ring => ring.scale)) * look.footprint * 1.04).toBeLessThan(340);
    }
  });
});

describe("milestonePlanFor", () => {
  it("pays day 7 in credits only, with no drop row", () => {
    const plan = milestonePlanFor(day(7));

    expect(plan.rows.map(row => row.key)).toEqual(["credits"]);
    expect(plan.title).toBe("One week");
    expect(plan.eyebrow).toBe("Milestone 1 of 5");
  });

  it("adds the drop the server paid, named by its rarity", () => {
    const plan = milestonePlanFor(day(14, { credits_earned: 300, loot: { rarity: "Rare", credits_earned: 350 } }));

    expect(plan.rows.map(row => row.label)).toEqual(["Credits", "Rare drop"]);
    expect(plan.rows[1].value).toBe(350);
  });

  it("adds the shield row on day 30 and lands it last", () => {
    const plan = milestonePlanFor(day(30, { credits_earned: 500, loot: { rarity: "Epic", credits_earned: 700 }, shield_unlocked: true }));

    expect(plan.rows.map(row => row.key)).toEqual(["credits", "drop", "shield"]);
    expect(plan.rows[2].at).toBeGreaterThan(plan.rows[1].at);
  });

  it("plays a lighter Shield is back version when only the shield is paid", () => {
    const plan = milestonePlanFor(day(30, { credits_earned: 0, shield_unlocked: true }));

    expect(plan.isShieldBack).toBe(true);
    expect(plan.title).toBe("Shield is back");
    expect(plan.eyebrow).toBeNull();
    expect(plan.rows.map(row => row.key)).toEqual(["shield"]);
    expect(plan.look.chargeMs).toBeLessThan(MILESTONE_LOOK[30].chargeMs);
  });

  it("takes the look of the biggest day below one it has no look for", () => {
    expect(milestonePlanFor(day(150)).title).toBe("One hundred days");
    expect(milestonePlanFor(day(45)).title).toBe("A whole month");
  });

  it("starts the snap after the charge", () => {
    expect(milestonePlanFor(day(60)).snapAtMs).toBe(160 + MILESTONE_LOOK[60].chargeMs);
  });

  it("writes a spoken line that names the milestone and what it paid", () => {
    const plan = milestonePlanFor(day(14, { credits_earned: 300, loot: { rarity: "Rare", credits_earned: 350 } }));

    expect(plan.announcement).toBe("Milestone 2 of 5. Two weeks. Fourteen days in a row. 300 credits. Rare drop, 350 credits.");
  });

  it("uses no emoji and no em dash", () => {
    for (const days of MILESTONE_DAYS) {
      const plan = milestonePlanFor(day(days));
      expect(`${plan.title} ${plan.sub} ${plan.announcement}`).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
    }
  });
});
