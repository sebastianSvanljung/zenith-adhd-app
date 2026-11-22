const {
  sessionExpiringCopy, rewardExpiredCopy, halfwayCopy, streakAtRiskCopy, weeklySummaryCopy, reengagementCopy,
} = require("../lib/notificationCopy.js");

describe("session notifications", () => {
  it("names the session and says the reward is about to expire", () => {
    expect(sessionExpiringCopy("Write report")).toEqual({
      title: "Your reward expires soon",
      body:  'Collect your reward for "Write report" before the time runs out.',
    });
  });

  it("tells someone whose reward ran out that the next session is a fresh start, without blame", () => {
    const { title, body } = rewardExpiredCopy("Write report");

    expect(title).toBe("Reward expired");
    expect(body).toContain('"Write report"');
    expect(body).toContain("fresh start");
    expect(`${title} ${body}`).not.toMatch(/missed|failed|lost|too late/i);
  });

  it("checks in at the halfway point", () => {
    expect(halfwayCopy("Write report")).toEqual({ title: "Halfway", body: 'Half of "Write report" is done. Keep going.' });
  });
});

describe("streak at risk", () => {
  it("puts the number first in the title", () => {
    expect(streakAtRiskCopy(14).title).toBe("14-day streak");
    expect(streakAtRiskCopy(1).title).toBe("1-day streak");
  });

  it("says what keeps the streak going", () => {
    expect(streakAtRiskCopy(14).body).toBe("One session before midnight keeps it going.");
  });
});

describe("weekly summary", () => {
  it("counts sessions and minutes", () => {
    expect(weeklySummaryCopy({ sessionCount: 5, totalMinutes: 120, topSkill: null })).toEqual({
      title: "Your week in focus",
      body:  "5 sessions, 120 minutes.",
    });
  });

  it("uses the singular for exactly one", () => {
    expect(weeklySummaryCopy({ sessionCount: 1, totalMinutes: 1, topSkill: null }).body).toBe("1 session, 1 minute.");
  });

  it("copes with counts arriving as strings from the database", () => {
    expect(weeklySummaryCopy({ sessionCount: "1", totalMinutes: "25", topSkill: null }).body).toBe("1 session, 25 minutes.");
  });

  it("adds the top skill when there is one", () => {
    expect(weeklySummaryCopy({ sessionCount: 3, totalMinutes: 75, topSkill: "Resolve" }).body)
      .toBe("3 sessions, 75 minutes. Top skill: Resolve.");
  });
});

describe("re-engagement", () => {
  it("uses the title for the hook, not the app name", () => {
    expect(reengagementCopy().title).toBe("Pick up where you left off");
  });
});

describe("house rules for every notification text", () => {
  const everyText = () => [
    sessionExpiringCopy("Task"), rewardExpiredCopy("Task"), halfwayCopy("Task"), streakAtRiskCopy(7),
    weeklySummaryCopy({ sessionCount: 2, totalMinutes: 50, topSkill: "Resolve" }), reengagementCopy(),
  ];

  it("never uses emoji", () => {
    for (const { title, body } of everyText()) {
      expect(title).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(body).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("never uses a long dash", () => {
    for (const { title, body } of everyText()) expect(`${title}${body}`).not.toContain("—");
  });

  it("never spends the title on the app name, since iOS already shows it", () => {
    for (const { title } of everyText()) expect(title).not.toMatch(/^tamiro\b/i);
  });
});
