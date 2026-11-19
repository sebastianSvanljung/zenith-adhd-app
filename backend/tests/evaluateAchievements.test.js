const { evaluateAchievements } = require("../achievementService.js");

// evaluateAchievements takes the pg client as an argument, so it can be tested
// against a fake one — no database, no network, same as the other suites here.
//
// The real function issues four shapes of query, in this order:
//   1. the stats SELECT            → one row of snake_case totals
//   2. SELECT achievement_key ...  → keys the user already has
//   3. INSERT ... RETURNING        → rowCount 1 on success, 0 if it already existed
//   4. UPDATE users SET system_credits ... → must never happen; recorded so tests can prove it
function createMockClient({ stats = {}, alreadyUnlocked = [], insertsThatConflict = [] } = {}) {
  const statsRow = {
    sessions_completed:  stats.sessionsCompleted  ?? 0,
    focus_minutes:       stats.focusMinutes       ?? 0,
    peak_sessions:       stats.peakSessions       ?? 0,
    hyperfocus_sessions: stats.hyperfocusSessions ?? 0,
    highest_skill_level: stats.highestSkillLevel  ?? 0,
    skills_above_ten:    stats.skillsAboveTen     ?? 0,
    prestige_total:      stats.prestigeTotal      ?? 0,
    best_streak:         stats.bestStreak         ?? 0,
    themes_owned:        stats.themesOwned        ?? 0,
    leaderboard_wins:          stats.leaderboardWins         ?? 0,
    leaderboard_perfect_weeks: stats.leaderboardPerfectWeeks ?? 0,
    leaderboard_win_streak:    stats.leaderboardWinStreak    ?? 0,
  };

  const issued = { inserted: [], creditUpdates: [] };

  const client = {
    issued,
    async query(sql, params) {
      if (sql.includes("FROM tasks WHERE user_id")) {
        return { rows: [statsRow], rowCount: 1 };
      }
      if (sql.includes("SELECT achievement_key FROM user_achievements")) {
        return { rows: alreadyUnlocked.map(key => ({ achievement_key: key })), rowCount: alreadyUnlocked.length };
      }
      if (sql.includes("INSERT INTO user_achievements")) {
        const key = params[1];
        // Simulates ON CONFLICT DO NOTHING finding an existing row.
        if (insertsThatConflict.includes(key)) return { rows: [], rowCount: 0 };
        issued.inserted.push(key);
        return { rows: [{ achievement_key: key }], rowCount: 1 };
      }
      if (sql.includes("UPDATE users SET system_credits")) {
        issued.creditUpdates.push(params[0]);
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected query in test: ${sql.slice(0, 60)}`);
    },
  };

  return client;
}

describe("evaluateAchievements", () => {
  it("unlocks nothing for a brand new account with no activity", async () => {
    const client = createMockClient();
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked).toEqual([]);
    expect(client.issued.inserted).toEqual([]);
    expect(client.issued.creditUpdates).toEqual([]);
  });

  it("unlocks the first-session achievement after one session", async () => {
    const client = createMockClient({ stats: { sessionsCompleted: 1 } });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key)).toContain("sessions_1");
  });

  it("does not unlock a threshold that has not been reached", async () => {
    const client = createMockClient({ stats: { sessionsCompleted: 9 } });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key)).toContain("sessions_1");
    expect(unlocked.map(entry => entry.key)).not.toContain("sessions_10");
  });

  it("unlocks exactly on the threshold, not one short", async () => {
    const client = createMockClient({ stats: { sessionsCompleted: 10 } });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key)).toContain("sessions_10");
  });

  it("skips achievements the user already holds", async () => {
    const client = createMockClient({
      stats: { sessionsCompleted: 10 },
      alreadyUnlocked: ["sessions_1", "sessions_10"],
    });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked).toEqual([]);
    expect(client.issued.inserted).toEqual([]);
  });

  it("pays no credits, whatever the rarity", async () => {
    const client = createMockClient({
      stats: { sessionsCompleted: 10 },
      alreadyUnlocked: ["sessions_1"],
    });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key)).toEqual(["sessions_10"]);
    expect(client.issued.creditUpdates).toEqual([]);
  });

  it("unlocks achievements that have no rarity", async () => {
    const client = createMockClient({ stats: { sessionsCompleted: 1, focusMinutes: 60 } });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key).sort()).toEqual(["minutes_60", "sessions_1"]);
  });

  it("does not report an unlock whose insert hit an existing row", async () => {
    const client = createMockClient({
      stats: { sessionsCompleted: 10 },
      insertsThatConflict: ["sessions_10"],
    });
    const unlocked = await evaluateAchievements(1, client);

    expect(client.issued.inserted).not.toContain("sessions_10");
    expect(unlocked.map(entry => entry.key)).not.toContain("sessions_10");
  });

  it("reports every achievement that unlocks at once", async () => {
    const client = createMockClient({ stats: { bestStreak: 30 } });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked.map(entry => entry.key)).toEqual(
      expect.arrayContaining(["streak_7", "streak_14", "streak_30"]),
    );
    expect(client.issued.creditUpdates).toEqual([]);
  });

  it("keeps streak achievements earned after the streak resets", async () => {
    // Streak is back to 0, but the unlock already exists — it must not be
    // re-awarded, and nothing should be revoked.
    const client = createMockClient({
      stats: { bestStreak: 0 },
      alreadyUnlocked: ["streak_7", "streak_14", "streak_30"],
    });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked).toEqual([]);
    expect(client.issued.creditUpdates).toEqual([]);
  });

  it("never unlocks a sealed leaderboard award, however good the stats", async () => {
    const client = createMockClient({
      stats: { leaderboardWins: 10, leaderboardWinStreak: 3, leaderboardPerfectWeeks: 1 },
    });
    const unlocked = await evaluateAchievements(1, client);

    expect(unlocked).toEqual([]);
    expect(client.issued.inserted).toEqual([]);
  });

  it("returns the detail the app needs to show an unlock", async () => {
    const client = createMockClient({ stats: { sessionsCompleted: 10 }, alreadyUnlocked: ["sessions_1"] });
    const [unlockedEntry] = await evaluateAchievements(1, client);

    expect(unlockedEntry).toEqual({
      key:         "sessions_10",
      title:       expect.any(String),
      description: expect.any(String),
      category:    "Sessions",
      lootRarity:  "Uncommon",
    });
  });
});
