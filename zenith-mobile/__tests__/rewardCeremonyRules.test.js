import {
  weightTierFor, recognitionLine, buildLedgerRows, spokenSummary, WEIGHT_TIERS,
} from "../src/constants/rewardCeremony";

describe("weightTierFor", () => {
  it.each([
    [5,   0.20],
    [14,  0.20],
    [15,  0.24],
    [59,  0.24],
    [60,  0.28],
    [119, 0.28],
    [120, 0.30],
    [240, 0.30],
  ])("a %i minute session gets a wash peaking at %f", (minutes, expectedPeak) => {
    expect(weightTierFor(minutes).washPeak).toBe(expectedPeak);
  });

  it("never lets the wash go above the 0.30 the readability audit measured", () => {
    for (const tier of WEIGHT_TIERS) expect(tier.washPeak).toBeLessThanOrEqual(0.30);
  });

  it("keeps even the lightest wash bright enough to be seen", () => {
    for (const tier of WEIGHT_TIERS) expect(tier.washPeak).toBeGreaterThanOrEqual(0.20);
  });

  it("gives longer sessions a longer count and a firmer landing, never a shorter one", () => {
    const counts = WEIGHT_TIERS.map(tier => tier.countMs);
    expect(counts).toEqual([...counts].sort((first, second) => second - first));
    expect(weightTierFor(120).landingHaptic).toBe("medium");
    expect(weightTierFor(5).landingHaptic).toBe("light");
  });

  it("keeps a Red Zone session on the lightest tier however long it is", () => {
    expect(weightTierFor(120, { isRedzone: true })).toBe(weightTierFor(5));
  });

  it("gives a first-ever session the heaviest tier even when it is five minutes", () => {
    expect(weightTierFor(5, { isFirstSession: true })).toBe(weightTierFor(120));
  });

  it("lets a first-ever session outrank the Red Zone", () => {
    expect(weightTierFor(5, { isFirstSession: true, isRedzone: true })).toBe(weightTierFor(120));
  });
});

describe("recognitionLine", () => {
  it("says something different for a short, a standard, a long and a first session", () => {
    const lines = [
      recognitionLine(5),
      recognitionLine(25),
      recognitionLine(60),
      recognitionLine(25, true),
    ];
    expect(new Set(lines).size).toBe(4);
  });

  it("switches wording exactly at 15 and 45 minutes", () => {
    expect(recognitionLine(14)).not.toBe(recognitionLine(15));
    expect(recognitionLine(44)).not.toBe(recognitionLine(45));
    expect(recognitionLine(15)).toBe(recognitionLine(44).replace("44", "15"));
  });

  it("lets a first session win over its length", () => {
    expect(recognitionLine(120, true)).toBe(recognitionLine(5, true));
  });

  // With the data line gone, this sentence is the only place the duration shows.
  it.each([5, 14, 15, 25, 44, 45, 60, 90, 120])("states the real %i minutes", (minutes) => {
    expect(recognitionLine(minutes)).toContain(String(minutes));
  });
});

describe("buildLedgerRows", () => {
  const plainResult = { reward: 240, credits_earned: 25 };

  it("lists only the credits for the plainest possible session", () => {
    const rows = buildLedgerRows(plainResult);
    expect(rows.map(row => row.key)).toEqual(["credits"]);
  });

  it("prints no rows at all when nothing was paid out", () => {
    expect(buildLedgerRows({ reward: 0, credits_earned: 0 })).toEqual([]);
  });

  it("puts the skill bar first and keeps the documented order after it", () => {
    const rows = buildLedgerRows({
      ...plainResult,
      skill_progress: { level_before: 3, level_after: 3, fraction_before: 0.1, fraction_after: 0.2 },
      streak_bonus: 50,
      comeback_bonus: 100,
      skill_milestone_credits: 200,
      focus_milestones: [{ minutes: 600, credits_earned: 100, loot: { rarity: "rare", credits_earned: 150 } }],
      achievements_unlocked: [{ key: "first_blood", title: "First Blood", credits: 30 }],
    });
    expect(rows.map(row => row.key)).toEqual([
      "skill", "achievements", "credits", "streak", "comeback", "level-milestone", "focus-600",
    ]);
  });

  it("names the streak day on the first-of-the-day row", () => {
    const rows = buildLedgerRows({ ...plainResult, streak_bonus: 50, user: { streak: 4 } });
    expect(rows.find(row => row.key === "streak").label).toBe("DAY 4 · FIRST OF THE DAY");
  });

  it("still shows the first-of-the-day bonus when the streak count is missing", () => {
    const rows = buildLedgerRows({ ...plainResult, streak_bonus: 50 });
    expect(rows.find(row => row.key === "streak").label).toBe("FIRST OF THE DAY");
  });

  it("shows no streak row on a second session the same day, when the server pays no bonus", () => {
    const rows = buildLedgerRows({ ...plainResult, streak_bonus: 0 });
    expect(rows.some(row => row.key === "streak")).toBe(false);
  });

  it("shows a focus milestone as the credits plus its guaranteed drop, what actually reached the balance", () => {
    const rows = buildLedgerRows({
      reward: 100,
      focus_milestones: [{ minutes: 600, credits_earned: 100, loot: { rarity: "rare", credits_earned: 150 } }],
    });
    const milestoneRow = rows.find(row => row.key === "focus-600");
    expect(milestoneRow.label).toBe("10H FOCUSED");
    expect(milestoneRow.value).toContain("+250");
  });

  it("gathers every unlocked achievement into one row of medals", () => {
    const awards = [{ key: "sessions_50", title: "Locked In" }, { key: "streak_7", title: "Heating Up" }];
    const rows = buildLedgerRows({ reward: 100, achievements_unlocked: awards });
    expect(rows).toEqual([{ key: "achievements", kind: "achievements", awards }]);
  });
});

describe("spokenSummary", () => {
  it("names the XP, credits and new skill level in one breath", () => {
    const sentence = spokenSummary(
      { reward: 240, credits_earned: 25, skill_progress: { level_after: 14 } },
      "Logic Flow",
    );
    expect(sentence).toBe("Session complete. 240 XP. 25 credits. Logic Flow level 14");
  });

  it("leaves out what did not happen", () => {
    expect(spokenSummary({ reward: 0, credits_earned: 0 }, "Logic Flow")).toBe("Session complete. 0 XP");
  });
});
