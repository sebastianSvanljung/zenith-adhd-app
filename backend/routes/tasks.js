const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { mutationLimiter } = require("../lib/rateLimiters.js");
const { pushUserPatch, presenceMap, broadcastPresence, setPresencePaused } = require("../lib/realtime.js");
const {
  calculateStake, getNeuralMult, getLocalHour, skillProgressFraction, applyRankXpMultiplier, TIER_MAX_TASKS, LOOT_DROP_CHANCE, STREAK_MILESTONES,
  FOCUS_TIME_MILESTONES, crossedFocusTimeMilestones,
  SKILL_LEVEL_MILESTONES, crossedSkillLevelMilestones, computeCreditableMinutes, computeSessionReward,
  TIER_MAX_PAUSE_SECONDS,
} = require("../lib/economy.js");
const { VALID_DURATIONS, parseReflectionInput } = require("../lib/validation.js");
const {
  EARLY_START_MINUTES, LINK_TOLERANCE_MINUTES, START_LOCK_MINUTES,
} = require("../lib/focusTogetherRules.js");
const { CREDIT_BY_RARITY, rollRarity } = require("../LootData.js");
const { evaluateAchievements } = require("../achievementService.js");
const { track: trackEvent, captureException, identify: identifyUser } = require("../analytics.js");

const router = express.Router();

// Adds `estimated_xp` to each running task: the XP it is expected to pay if it
// finishes as planned. It comes from the same function that pays the session
// (computeSessionReward), fed with the skill's state right now, so what the screen
// promises while a session runs is what completion pays, for every plan.
//
// Display only. It runs after a task has been committed, so it must never be the
// reason a request fails: on any error the tasks come back without the field, and the
// app shows a dash instead of a number.
async function attachEstimatedXp(db, userId, tasks) {
  try {
    const skillIds = [...new Set(tasks.map(task => task.skill_id).filter(skillId => skillId != null))];
    const skillRows = skillIds.length === 0 ? [] : (await db.query(
      `SELECT skill_id, level, prestige_level, prestige_boost_until
       FROM user_skills
       WHERE user_id = $1 AND skill_id = ANY($2::int[])`,
      [userId, skillIds],
    )).rows;
    const skillById = new Map(skillRows.map(row => [row.skill_id, row]));

    return tasks.map(task => {
      const skillRow        = skillById.get(task.skill_id);
      const durationMinutes = Math.min(parseInt(task.duration_minutes) || 0, 180);
      const reward = computeSessionReward({
        stakeAmount:       task.stake_amount,
        durationMinutes,
        creditableMinutes: durationMinutes,
        lockedNeuralMult:  task.neural_mult,
        // A boost that ends before the session does stops counting at the deadline.
        completesAt:       new Date(task.deadline),
        skill: skillRow ? {
          level:         parseInt(skillRow.level),
          prestigeLevel: parseInt(skillRow.prestige_level || 0),
          boostUntil:    skillRow.prestige_boost_until,
        } : null,
      });
      // The total is what the running-session screens show; the skill's own part is what
      // the Dashboard's skill bar previews, since only that part goes into the skill.
      return { ...task, estimated_xp: reward.totalXp, estimated_skill_xp: reward.skillXp };
    });
  } catch (estimateError) {
    console.error("[ESTIMATED_XP] Skipped:", estimateError.message);
    captureException(estimateError, undefined, { context: "route_tasks_estimated_xp" });
    return tasks;
  }
}

// Locks the scheduled Focus Together session a task is being started for, and
// checks this user may start it right now. Every time check here uses the
// database's clock (NOW()), never the phone's, so moving a phone's time forward
// can't open a session early. The row lock makes a double tap, or the automatic
// start racing a manual tap, wait its turn: the second request only gets the lock
// after the first has committed, sees its task, and is turned away instead of
// creating a second staked task.
// Returns { session } when the start is allowed, or { rejection } holding the
// status and body to answer with.
async function lockScheduledSession(client, focusSessionId, userId) {
  const reject = (status, error, message) => ({ rejection: { status, body: { error, message } } });

  if (!Number.isInteger(focusSessionId) || focusSessionId <= 0) {
    return reject(400, "INVALID_FOCUS_SESSION", "That scheduled session isn't valid.");
  }

  // Ownership and status live in the WHERE, so the lock can only ever be taken on
  // a session this user belongs to. COMPLETED is included so a second start after
  // both sides linked is answered "already started" instead of "not found".
  const sessionRes = await client.query(
    `SELECT creator_id, creator_task_id, invitee_task_id, skill_name, task_title,
            (scheduled_at <= NOW() + make_interval(mins => $3)) AS is_open
     FROM focus_together_sessions
     WHERE id = $1 AND status IN ('ACCEPTED', 'COMPLETED') AND (creator_id = $2 OR invitee_id = $2)
     FOR UPDATE`,
    [focusSessionId, userId, EARLY_START_MINUTES + LINK_TOLERANCE_MINUTES],
  );
  const session = sessionRes.rows[0];
  if (!session) {
    return reject(404, "FOCUS_SESSION_NOT_FOUND", "That scheduled session is no longer available.");
  }

  const ownTaskId = session.creator_id === userId ? session.creator_task_id : session.invitee_task_id;
  if (ownTaskId) {
    return reject(409, "FOCUS_SESSION_ALREADY_STARTED", "You've already started this session.");
  }
  if (!session.is_open) {
    return reject(409, "FOCUS_SESSION_NOT_OPEN", "This session hasn't opened yet.");
  }

  // A shared session is the one thing you're doing, and the session screen only
  // shows one task, so a scheduled start is refused while any other task runs.
  const running = await client.query(
    "SELECT 1 FROM tasks WHERE user_id = $1 AND status = 'ACTIVE' LIMIT 1",
    [userId],
  );
  if (running.rows.length > 0) {
    return reject(409, "ANOTHER_SESSION_RUNNING", "Finish or end your current session before joining this one.");
  }

  return { session };
}

// Whether this person has an accepted scheduled session they haven't started that is
// about to begin: from START_LOCK_MINUTES before the start until the start itself. Once
// the start time has passed a solo session can no longer collide with it, so the lock
// ends there. Uses the database's clock, like every other time check here. The parameter
// is cast explicitly so Postgres never has to guess its type.
async function hasScheduledSessionStartingSoon(client, userId) {
  const result = await client.query(
    `SELECT 1 FROM focus_together_sessions
     WHERE status = 'ACCEPTED'
       AND ((creator_id = $1 AND creator_task_id IS NULL)
         OR (invitee_id = $1 AND invitee_task_id IS NULL))
       AND scheduled_at >  NOW()
       AND scheduled_at <= NOW() + make_interval(mins => $2::int)
     LIMIT 1`,
    [userId, START_LOCK_MINUTES],
  );
  return result.rows.length > 0;
}

router.post("/api/tasks", requireAuth, mutationLimiter, async (req, res) => {
  const { taskName, durationMinutes, stakeAmount, skillName, focusSessionId } = req.body;
  const externalId = req.auth.userId;

  // A scheduled Focus Together start takes its title and skill from the session
  // itself (see below), so there is no name from the phone to validate, and nothing
  // typed by the client ends up in it.
  const isScheduledStart = focusSessionId !== undefined && focusSessionId !== null;
  if (!isScheduledStart && (!taskName || typeof taskName !== "string" || taskName.trim().length === 0 || taskName.length > 200))
    return res.status(400).json({ error: "Task name must be 1–200 characters" });

  const parsedDuration = parseInt(durationMinutes);
  if (!VALID_DURATIONS.has(parsedDuration)) {
    return res.status(400).json({ error: "Duration must be 5, 10, 15, 20, 30, 45, 60, 90, or 120 minutes" });
  }

  const taskClient = await pool.connect();
  try {
    await taskClient.query("BEGIN");

    const taskUserRes = await taskClient.query(
      "SELECT id FROM users WHERE external_id = $1",
      [externalId],
    );
    if (taskUserRes.rows.length === 0) {
      await taskClient.query("ROLLBACK");
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }
    const internalUserId = taskUserRes.rows[0].id;

    // A start tied to a scheduled session is checked and locked before anything is
    // created, so a rejected start never leaves a staked task behind. The client
    // only sends the id on purpose (from the scheduled-session card), so a bad one
    // is refused rather than quietly turned into an unlinked session.
    let scheduledSession = null;
    if (isScheduledStart) {
      const { session, rejection } = await lockScheduledSession(taskClient, focusSessionId, internalUserId);
      if (rejection) {
        await taskClient.query("ROLLBACK");
        return res.status(rejection.status).json(rejection.body);
      }
      scheduledSession = session;
    }

    // An ordinary start is refused while a scheduled session is about to begin (see
    // START_LOCK_MINUTES). The scheduled start itself is never affected: it is the
    // very thing being waited for.
    if (!isScheduledStart && await hasScheduledSessionStartingSoon(taskClient, internalUserId)) {
      await taskClient.query("ROLLBACK");
      return res.status(409).json({
        error:   "SCHEDULED_SESSION_STARTING",
        message: "You have a Focus Together session about to start. Wait for it, or cancel it to start something else.",
      });
    }

    // What the task is called and which skill it trains. For a scheduled start both
    // come from the session's shared assignment, read under the lock above so a
    // re-roll can't slip in halfway. A session accepted before assignments existed
    // has none: it gets a plain title and the normal default skill.
    const startTitle     = scheduledSession ? (scheduledSession.task_title ?? "Focus Together") : taskName;
    const startSkillName = scheduledSession ? scheduledSession.skill_name : skillName;

    const taskTierRow = await taskClient.query(
      "SELECT COALESCE(account_tier,0) AS account_tier, COALESCE(role,'FREE') AS role, COALESCE(timezone,'UTC') AS timezone FROM users WHERE id = $1",
      [internalUserId],
    );
    const { account_tier: cTier, role: cRole, timezone: playerTimezone } = taskTierRow.rows[0];

    const taskMaxLimit = cRole === "ADMIN" ? Infinity : (TIER_MAX_TASKS[cTier] ?? 5);
    if (taskMaxLimit !== Infinity) {
      const taskActiveCount = await taskClient.query(
        "SELECT COUNT(*) FROM tasks WHERE user_id = $1 AND status = 'ACTIVE'",
        [internalUserId],
      );
      if (parseInt(taskActiveCount.rows[0].count) >= taskMaxLimit) {
        await taskClient.query("ROLLBACK");
        // Not a paywall — every tier hits the same wall, by design. Still worth
        // knowing how often someone tries to run a second task at once.
        trackEvent(externalId, "second_task_blocked", { tier: cTier });
        return res.status(403).json({
          error: "TASK LIMIT REACHED",
          message: "Finish or end your current session before starting another.",
        });
      }
    }

    let targetSkillId = null;
    let resolvedSkillName = null;
    
    // Skill lookup with fallback to "Resolve" if not found
    if (startSkillName) {
      const targetSkillRes = await taskClient.query(
        "SELECT id, name FROM skills WHERE LOWER(name) = LOWER($1)",
        [startSkillName],
      );
      if (targetSkillRes.rows[0]?.id) {
        targetSkillId = targetSkillRes.rows[0].id;
        resolvedSkillName = targetSkillRes.rows[0].name;
      } else {
        // Fallback to "Resolve" skill if not found - prevents UNKNOWN bug
        const fallbackRes = await taskClient.query(
          "SELECT id, name FROM skills WHERE LOWER(name) = LOWER($1)",
          ["Resolve"],
        );
        if (fallbackRes.rows[0]) {
          targetSkillId = fallbackRes.rows[0].id;
          resolvedSkillName = fallbackRes.rows[0].name;
        }
      }
    } else {
      // Default to "Resolve" skill when no skillName provided
      const defaultRes = await taskClient.query(
        "SELECT id, name FROM skills WHERE LOWER(name) = LOWER($1)",
        ["Resolve"],
      );
      if (defaultRes.rows[0]) {
        targetSkillId = defaultRes.rows[0].id;
        resolvedSkillName = defaultRes.rows[0].name;
      }
    }

    // Stake is calculated server-side from duration + the player's local hour (Red
    // Zone check). The client's stakeAmount is ignored, so it can't pick its own.
    // The Neural Clock multiplier is locked in here too, from the same hour, so
    // a session that starts in one window earns that window's rate even if it
    // finishes in another — what the player sees at the start is what pays out.
    // The hour is the player's own local hour: the windows are described to them
    // in local time (Red Zone is "12AM-5AM"), and the server's clock is UTC.
    const startHour   = getLocalHour(playerTimezone);
    const serverStake = calculateStake(parsedDuration, startHour);
    const neuralMult  = getNeuralMult(startHour);

    const newTask = await taskClient.query(
      `INSERT INTO tasks (user_id, title, duration_minutes, stake_amount, status, deadline, skill_id, neural_mult)
        VALUES ($1, $2, $3, $4, 'ACTIVE', NOW() + ($5 || ' minutes')::interval, $6, $7)
        RETURNING *, NOW() AS server_now`,
      [
        internalUserId,
        startTitle,
        durationMinutes,
        serverStake,
        String(parseFloat(durationMinutes)),
        targetSkillId,
        neuralMult,
      ],
    );

    // Links this task back to the scheduled Focus Together session it was started
    // for. It runs in the same transaction as the INSERT above, under the row lock
    // taken at the top, so "task created but link failed" can't happen. Starting a
    // real session never implicitly accepts an invite: only ACCEPTED sessions get
    // this far.
    if (scheduledSession) {
      const column = scheduledSession.creator_id === internalUserId ? "creator_task_id" : "invitee_task_id";
      await taskClient.query(
        `UPDATE focus_together_sessions SET ${column} = $1 WHERE id = $2`,
        [newTask.rows[0].id, focusSessionId],
      );
      await taskClient.query(
        `UPDATE focus_together_sessions SET status = 'COMPLETED'
         WHERE id = $1 AND creator_task_id IS NOT NULL AND invitee_task_id IS NOT NULL`,
        [focusSessionId],
      );
    }

    await taskClient.query("COMMIT");
    pushUserPatch(externalId).catch(() => {});

    // Skill and duration distribution across many of these is what answers
    // whether 12 skills is too many and whether long sessions get used at all.
    // The task's title is deliberately not included — it's the user's own words.
    trackEvent(externalId, "session_started", {
      duration_minutes: parsedDuration,
      skill:            resolvedSkillName,
      tier:             cTier ?? 0,
      hour_of_day:      new Date().getHours(),
    });

    presenceMap.set(externalId, {
      sessionId: Math.random().toString(36).slice(2, 10),
      skillName: resolvedSkillName || "Focus",
      duration:  parsedDuration,
      startedAt: new Date().toISOString(),
      tier:      cTier ?? 0,
    });
    broadcastPresence();

    const [startedTask] = await attachEstimatedXp(taskClient, internalUserId, [newTask.rows[0]]);
    res.status(201).json({
      ...startedTask,
      skill_name: resolvedSkillName,
    });
  } catch (err) {
    await taskClient.query("ROLLBACK");
    console.error("TASK_ERROR:", err.message);
    captureException(err, externalId, { context: "route_tasks_create" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  } finally {
    taskClient.release();
  }
});

router.get("/api/tasks", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const tasksUserRes = await pool.query(
      "SELECT id FROM users WHERE external_id = $1",
      [externalId],
    );
    if (tasksUserRes.rows.length === 0) return res.json([]);

    const tasksListRes = await pool.query(
      `SELECT tasks.*,
              skills.name                              AS skill_name,
              COALESCE(user_skills.prestige_level, 0)   AS prestige_level,
              NOW()                                     AS server_now
       FROM tasks
       LEFT JOIN skills      ON skills.id = tasks.skill_id
       LEFT JOIN user_skills ON user_skills.skill_id = tasks.skill_id
                             AND user_skills.user_id  = tasks.user_id::integer
       WHERE tasks.user_id = $1 AND tasks.status = 'ACTIVE'`,
      [tasksUserRes.rows[0].id],
    );
    res.json(await attachEstimatedXp(pool, tasksUserRes.rows[0].id, tasksListRes.rows));
  } catch (err) {
    captureException(err, externalId, { context: "route_tasks_list" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.get("/api/tasks/active/:externalId", requireAuth, async (req, res) => {
  try {
    const externalId = req.auth.userId;

    const activeUserRes = await pool.query(
      "SELECT id FROM users WHERE external_id = $1",
      [externalId],
    );
    if (activeUserRes.rows.length === 0)
      return res.status(404).json({ message: "NO ACTIVE MISSION!" });

    const activeTasksRes = await pool.query(
      "SELECT *, NOW() AS server_now FROM tasks WHERE user_id = $1 AND status = 'ACTIVE' LIMIT 1",
      [activeUserRes.rows[0].id],
    );

    if (activeTasksRes.rows.length > 0) {
      const [activeTask] = await attachEstimatedXp(pool, activeUserRes.rows[0].id, [activeTasksRes.rows[0]]);
      res.json(activeTask);
    } else {
      res.status(404).json({ message: "NO ACTIVE MISSION!" });
    }
  } catch (err) {
    console.error(err);
    captureException(err, req.auth.userId, { context: "route_tasks_active" });
    res.status(500).send("SERVER ERROR!!!");
  }
});

router.post("/api/tasks/:id/complete", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  const completeClient = await pool.connect();
  try {
    await completeClient.query("BEGIN");

    const taskRes = await completeClient.query(
      `SELECT tasks.id,
              tasks.title            AS "taskName",
              tasks.duration_minutes AS "durationMinutes",
              tasks.stake_amount     AS "stakeAmount",
              tasks.user_id          AS "userId",
              tasks.status,
              tasks.skill_id         AS "skillId",
              tasks.neural_mult      AS "neuralMult",
              tasks.created_at       AS "createdAt",
              tasks.deadline,
              tasks.paused_at        AS "pausedAt",
              (NOW() >= tasks.deadline)       AS "deadlinePassed",
              EXTRACT(EPOCH FROM (tasks.deadline - NOW()))::int AS "secondsRemaining"
       FROM tasks
       JOIN users ON tasks.user_id::text = users.id::text
       WHERE tasks.id::text = $1 AND users.external_id::text = $2
       FOR UPDATE OF tasks`,
      [String(id), String(externalId)],
    );
    // FOR UPDATE locks this task's row until the transaction ends. Without it, many
    // simultaneous completions of the same task all read it as not yet completed
    // and each one paid out. Now the second one waits here until the first has
    // committed, then reads the new status and is turned away just below.

    const task = taskRes.rows[0];
    if (!task) {
      await completeClient.query("ROLLBACK");
      return res.status(404).json({ error: "TASK_NOT_FOUND" });
    }
    if (task.status === "SUCCESS") {
      await completeClient.query("ROLLBACK");
      return res.status(400).json({ error: "TASK_ALREADY_COMPLETED" });
    }
    if (task.pausedAt) {
      await completeClient.query("ROLLBACK");
      return res.status(400).json({ error: "TASK_PAUSED" });
    }
    if (!task.deadlinePassed) {
      await completeClient.query("ROLLBACK");
      return res.status(425).json({
        error: "TASK_NOT_YET_COMPLETE",
        seconds_remaining: Math.max(0, task.secondsRemaining),
      });
    }

    const userRow = await completeClient.query(
      `SELECT xp, level, total_xp,
              COALESCE(system_credits, 0) AS credits,
              COALESCE(account_tier, 0)   AS account_tier,
              COALESCE(role, 'FREE')      AS role,
              COALESCE(streak, 0)         AS streak,
              COALESCE(first_task_completed, false) AS first_task_completed,
              COALESCE(timezone, 'UTC')   AS timezone,
              COALESCE(total_focus_minutes, 0) AS total_focus_minutes
       FROM users WHERE id::text = $1`,
      [String(task.userId)],
    );
    const { xp, level, total_xp, credits, account_tier, role, streak, first_task_completed, timezone, total_focus_minutes } = userRow.rows[0];

    const durationMins = Math.min(parseInt(task.durationMinutes) || 0, 180);
    const xpRequiredForLevel = (lvl) => Math.max(1, Math.floor(100 * Math.pow(lvl, 1.6)));

    const streakCount  = parseInt(streak || 0);

    // A user can have several tasks active at once (task slots), but can only
    // actually focus on one at a time — without this, stacking short tasks
    // into the same real window pays out N× the reward for that time. Only
    // the portion of this task's window not already claimed by one of the
    // user's other completed tasks earns anything.
    const overlappingRes = await completeClient.query(
      `SELECT created_at AS "start", deadline AS "end"
       FROM tasks
       WHERE user_id::text = $1 AND status = 'SUCCESS' AND id::text != $2
         AND created_at < $3 AND deadline > $4`,
      [String(task.userId), String(id), task.deadline, task.createdAt],
    );
    // Resuming from a pause pushes the deadline out by the paused time but leaves
    // created_at alone, so the window between them is longer than the session
    // itself. Time spent paused is not focus time, so a session can never earn more
    // than its own length, however long the window has stretched. Without this cap
    // the payout grew with the pause, and the pause allowance depends on the plan.
    const creditableMinutes = Math.min(
      computeCreditableMinutes(
        new Date(task.createdAt),
        new Date(task.deadline),
        overlappingRes.rows.map(row => ({ start: new Date(row.start), end: new Date(row.end) })),
      ),
      durationMins,
    );
    const overlapMinutes = durationMins - creditableMinutes;

    // What the session pays comes from one shared function (see economy.js), the same
    // one the running-session estimate uses. With no skill it is the stake XP alone;
    // once the skill row has been read below, it is worked out again with the skill.
    const rewardInput = {
      stakeAmount:      task.stakeAmount,
      durationMinutes:  durationMins,
      creditableMinutes,
      lockedNeuralMult: task.neuralMult,
    };
    let reward = computeSessionReward({ ...rewardInput, skill: null });
    const sessionCr = reward.sessionCredits;

    let completedSkillName         = null;
    let skillLeveledUp             = false;
    let skillHit99                 = false;
    let returnedSkillLevel         = null;
    let skillMilestoneCreditsEarned = 0;
    let appliedNeuralMult          = null; // stays null when no skill XP was awarded
    let skillProgress              = null; // before/after of the skill bar, null when no skill XP was awarded
    if (task.skillId) {
      const skillRow = await completeClient.query(
        `SELECT user_skills.id, user_skills.xp, user_skills.level, user_skills.next_level_xp, user_skills.prestige_level,
                user_skills.prestige_boost_until, skills.name AS skill_name
         FROM user_skills
         JOIN skills ON user_skills.skill_id = skills.id
         WHERE user_skills.user_id = $1 AND user_skills.skill_id = $2`,
        [task.userId, task.skillId],
      );
      if (skillRow.rows.length > 0) {
        const skillData = skillRow.rows[0];
        completedSkillName = skillData.skill_name;
        const skillLevel       = parseInt(skillData.level);
        reward = computeSessionReward({
          ...rewardInput,
          skill: {
            level:         skillLevel,
            prestigeLevel: parseInt(skillData.prestige_level || 0),
            boostUntil:    skillData.prestige_boost_until,
          },
        });
        appliedNeuralMult = reward.appliedNeuralMult;
        const finalSkillXp = reward.skillXp;
        const skillXpBefore = parseInt(skillData.xp);
        let skillXp    = skillXpBefore + finalSkillXp;
        let newSkillLevel = skillLevel;
        let nextSkillLevelXpRequired   = xpRequiredForLevel(newSkillLevel);
        const xpRequiredBefore = nextSkillLevelXpRequired;
        while (skillXp >= nextSkillLevelXpRequired && newSkillLevel < 99) { skillXp -= nextSkillLevelXpRequired; newSkillLevel++; nextSkillLevelXpRequired = xpRequiredForLevel(newSkillLevel); }
        skillLeveledUp = newSkillLevel > skillLevel;
        skillHit99     = newSkillLevel === 99 && skillLevel < 99;
        returnedSkillLevel = newSkillLevel;
        skillProgress = {
          level_before:    skillLevel,
          level_after:     newSkillLevel,
          fraction_before: skillProgressFraction(skillXpBefore, xpRequiredBefore),
          fraction_after:  skillProgressFraction(skillXp, nextSkillLevelXpRequired),
        };
        await completeClient.query(
          `UPDATE user_skills SET xp = $1, level = $2, next_level_xp = $3 WHERE id = $4`,
          [skillXp, newSkillLevel, nextSkillLevelXpRequired, skillData.id],
        );

        // Per-skill level milestones (10/20/.../90) — a big XP gain can cross
        // more than one in a single session, so each crossed threshold is
        // claimed independently. Same SAVEPOINT isolation as the streak
        // milestone block below: a failure here must never cost the session
        // its already-earned XP, credits, or loot.
        const crossedLevels = crossedSkillLevelMilestones(skillLevel, newSkillLevel);
        if (crossedLevels.length > 0) {
          await completeClient.query("SAVEPOINT skill_milestone_processing");
          try {
            for (const crossedLevel of crossedLevels) {
              const skillMilestoneInsert = await completeClient.query(
                `INSERT INTO skill_level_milestones (user_id, skill_id, level)
                 VALUES ($1::integer, $2, $3) ON CONFLICT DO NOTHING`,
                [parseInt(task.userId, 10), skillData.id, crossedLevel],
              );
              if (skillMilestoneInsert.rowCount === 1) {
                const reward = SKILL_LEVEL_MILESTONES[crossedLevel];
                await completeClient.query(
                  `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
                  [reward, String(task.userId)],
                );
                skillMilestoneCreditsEarned += reward;
              }
            }
            await completeClient.query("RELEASE SAVEPOINT skill_milestone_processing");
          } catch (skillMilestoneError) {
            console.error("[SKILL_MILESTONE] Processing failed:", skillMilestoneError.message);
            captureException(skillMilestoneError, externalId, { context: "route_tasks_skill_milestone" });
            await completeClient.query("ROLLBACK TO SAVEPOINT skill_milestone_processing");
            await completeClient.query("RELEASE SAVEPOINT skill_milestone_processing");
          }
        }
      }
    }

    const totalXpGained = reward.totalXp;
    let globalXp      = parseInt(xp) + applyRankXpMultiplier(totalXpGained);
    let globalLevel     = parseInt(level);
    let globalTotalXp = (parseInt(total_xp) || 0) + totalXpGained;
    let nextGlobalLevelXpRequired    = xpRequiredForLevel(globalLevel);
    let leveledUp = false;
    while (globalXp >= nextGlobalLevelXpRequired) { globalXp -= nextGlobalLevelXpRequired; globalLevel++; nextGlobalLevelXpRequired = xpRequiredForLevel(globalLevel); leveledUp = true; }

    const oldTotalFocusMinutes = parseInt(total_focus_minutes) || 0;
    const newTotalFocusMinutes = oldTotalFocusMinutes + creditableMinutes;

    // last_reboot = NOW() starts the regen clock fresh from the moment the task ends.
    const updatedUser = await completeClient.query(
      `UPDATE users
       SET xp = $1, level = $2, current_level = $2, total_xp = $3,
           system_credits = system_credits + $5,
           total_focus_minutes = $6,
           streak = CASE
             WHEN streak_last_updated IS NULL
               OR DATE(streak_last_updated AT TIME ZONE COALESCE(timezone, 'UTC'))
                < DATE(NOW() AT TIME ZONE COALESCE(timezone, 'UTC'))
             THEN streak + 1
             ELSE streak
           END,
           strikes = 0,
           streak_in_grace = false,
           streak_last_updated = NOW(),
           last_reboot = NOW(),
           reengagement_push_sent = false
       WHERE id::text = $4 RETURNING *`,
      [globalXp, globalLevel, globalTotalXp, String(task.userId), sessionCr, newTotalFocusMinutes],
    );

    // Determine whether the streak actually incremented this session.
    // The UPDATE increments streak only when streak_last_updated was on a previous
    // calendar day, so comparing the old and new values gives a reliable signal.
    const newStreakCount     = parseInt(updatedUser.rows[0].streak || 0);
    const streakDidIncrement = newStreakCount > streakCount;
    let   streakBonus        = 0;
    let   comebackBonus      = 0;
    let   milestoneClaimed   = null;

    // Comeback bonus — fires when the user completes their first session after a
    // full streak reset (streak was 0 before this session). It rewards the act of
    // returning, not the streak length. Separate from the regular streak bonus so
    // both can display independently in the UI.
    if (streakCount === 0 && newStreakCount === 1) {
      comebackBonus = 50;
      await completeClient.query(
        `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
        [comebackBonus, String(task.userId)],
      );
    }

    if (streakDidIncrement) {
      // Flat +50 CR for extending the streak — replaces the old XP multiplier.
      // A multiplier compounds unfairly for long-term users; a flat credit bonus
      // is spendable, visible, and equal in value per session.
      streakBonus = 50;
      await completeClient.query(
        `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
        [streakBonus, String(task.userId)],
      );

      const milestoneConfig = STREAK_MILESTONES[newStreakCount];
      if (milestoneConfig) {
        // SAVEPOINT isolates milestone processing from the main transaction.
        // If any milestone SQL fails, ROLLBACK TO SAVEPOINT reverts only the
        // milestone queries — the session completion, XP, loot, and the +50 CR
        // streak bonus above all survive and get committed normally.
        // Without SAVEPOINT, a milestone failure puts the whole transaction into
        // an aborted state, causing the COMMIT below to throw and rolling back
        // the entire session completion.
        await completeClient.query("SAVEPOINT milestone_processing");
        try {
          // INSERT ... ON CONFLICT DO NOTHING — rowCount 1 = first claim, 0 = already claimed.
          // The PRIMARY KEY (user_id, milestone) makes double-award impossible even under
          // concurrent requests — the second INSERT simply returns rowCount 0.
          const milestoneInsert = await completeClient.query(
            `INSERT INTO streak_milestones (user_id, milestone)
             VALUES ($1::integer, $2) ON CONFLICT DO NOTHING`,
            [parseInt(task.userId, 10), newStreakCount],
          );

          if (milestoneInsert.rowCount === 1) {
            await completeClient.query(
              `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
              [milestoneConfig.credits, String(task.userId)],
            );

            let milestoneLoot = null;
            if (milestoneConfig.lootRarity) {
              const milestoneLootCredits = CREDIT_BY_RARITY[milestoneConfig.lootRarity] ?? 50;
              await completeClient.query(
                `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
                [milestoneLootCredits, String(task.userId)],
              );
              milestoneLoot = { rarity: milestoneConfig.lootRarity, credits_earned: milestoneLootCredits };
            }

            milestoneClaimed = {
              days:            newStreakCount,
              credits_earned:  milestoneConfig.credits,
              loot:            milestoneLoot,
              shield_unlocked: milestoneConfig.shieldUnlock,
            };
          }

          // Deliberately outside the rowCount === 1 branch above: that INSERT's
          // PRIMARY KEY (user_id, milestone) makes the credits/loot reward a
          // true lifetime-once achievement, which is correct — but the shield
          // grant piggybacked on the same row used to mean Free/PRO could only
          // ever get a shield once, period, since re-crossing 30 days always
          // conflicted on that same row and silently granted nothing. The
          // shield is a renewable permission, not an achievement, so it checks
          // the streak length directly instead of whether this exact
          // milestone number has ever been claimed before.
          if (milestoneConfig.shieldUnlock) {
            await completeClient.query(
              `UPDATE users SET streak_shield = true WHERE id::text = $1`,
              [String(task.userId)],
            );

            // On a re-grant, milestoneClaimed was never built above (the credits/
            // loot INSERT correctly conflicted), which used to mean the client
            // was never told the shield came back — the account's streak_shield
            // flipped true on the server with no celebration and no confirmation
            // on screen. The shield still has no credits or loot of its own to
            // report here; only the one-time reward stays gated behind the INSERT.
            if (!milestoneClaimed) {
              milestoneClaimed = {
                days:            newStreakCount,
                credits_earned:  0,
                loot:            null,
                shield_unlocked: true,
              };
            }
          }
          await completeClient.query("RELEASE SAVEPOINT milestone_processing");
        } catch (milestoneError) {
          console.error("[MILESTONE] Processing failed:", milestoneError.message);
          captureException(milestoneError, externalId, { context: "route_tasks_streak_milestone" });
          await completeClient.query("ROLLBACK TO SAVEPOINT milestone_processing");
          await completeClient.query("RELEASE SAVEPOINT milestone_processing");
        }
      }
    }

    // Lifetime focus-time milestones — a single big session (or a stake that
    // spans an unusually long window) could cross more than one threshold at
    // once, so this loops like the skill-level milestone block above rather
    // than doing a single lookup like the streak milestone block does.
    const focusMilestonesClaimed = [];
    const crossedFocusMinutes = crossedFocusTimeMilestones(oldTotalFocusMinutes, newTotalFocusMinutes);
    if (crossedFocusMinutes.length > 0) {
      await completeClient.query("SAVEPOINT focus_milestone_processing");
      try {
        for (const crossedMinutes of crossedFocusMinutes) {
          const config = FOCUS_TIME_MILESTONES[crossedMinutes];
          const focusMilestoneInsert = await completeClient.query(
            `INSERT INTO focus_time_milestones (user_id, minutes)
             VALUES ($1::integer, $2) ON CONFLICT DO NOTHING`,
            [parseInt(task.userId, 10), crossedMinutes],
          );
          if (focusMilestoneInsert.rowCount === 1) {
            const lootCredits = CREDIT_BY_RARITY[config.lootRarity] ?? 50;
            await completeClient.query(
              `UPDATE users SET system_credits = system_credits + $1 WHERE id::text = $2`,
              [config.credits + lootCredits, String(task.userId)],
            );
            focusMilestonesClaimed.push({
              minutes:        crossedMinutes,
              credits_earned: config.credits,
              loot:           { rarity: config.lootRarity, credits_earned: lootCredits },
            });
          }
        }
        await completeClient.query("RELEASE SAVEPOINT focus_milestone_processing");
      } catch (focusMilestoneError) {
        console.error("[FOCUS_MILESTONE] Processing failed:", focusMilestoneError.message);
        captureException(focusMilestoneError, externalId, { context: "route_tasks_focus_milestone" });
        await completeClient.query("ROLLBACK TO SAVEPOINT focus_milestone_processing");
        await completeClient.query("RELEASE SAVEPOINT focus_milestone_processing");
      }
    }

    // Loot drop: guaranteed Epic on first ever session, normal RNG after that. 
    // Skipped entirely at zero credit (fully overlapped by another session) —
    // a stacked completion shouldn't also buy an extra loot roll.
    const dropChance = LOOT_DROP_CHANCE;
    let drop = null;
    if (creditableMinutes > 0 && (!first_task_completed || Math.random() < dropChance)) {
      const rarity      = !first_task_completed ? "Epic" : rollRarity(Math.random() * 100);
      const dropCredits = CREDIT_BY_RARITY[rarity] ?? 50;
      await completeClient.query(
        `UPDATE users SET system_credits = system_credits + $1, first_task_completed = true WHERE id = $2`,
        [dropCredits, task.userId],
      );
      drop = { rarity, credits_earned: dropCredits };
    } else if (!first_task_completed) {
      // Still mark first task done even if no drop rolled after the first
      await completeClient.query(
        `UPDATE users SET first_task_completed = true WHERE id = $1`,
        [task.userId],
      );
    }

    await completeClient.query(
      `UPDATE tasks SET status = 'SUCCESS', completed_at = NOW(), credited_minutes = $2 WHERE id::text = $1`,
      [String(id), creditableMinutes],
    );

    await completeClient.query(
      `INSERT INTO daily_stats (user_id, date, focus_minutes)
       VALUES ($1::integer, DATE(NOW() AT TIME ZONE $3), $2)
       ON CONFLICT (user_id, date)
       DO UPDATE SET focus_minutes = daily_stats.focus_minutes + EXCLUDED.focus_minutes`,
      [task.userId, creditableMinutes, timezone],
    );

    // Evaluated after the task is marked SUCCESS, because the thresholds count
    // completed sessions, and before COMMIT so an unlock can never be credited
    // without the session that earned it committing too.
    //
    // Wrapped in a SAVEPOINT for the same reason the milestone block above is:
    // achievements are a bonus, and a failure here must never cost someone the
    // XP, credits and loot they already earned. Postgres aborts the whole
    // transaction on any error, so a bare try/catch would not be enough — the
    // savepoint is what lets the session completion survive.
    let unlockedAchievements = [];
    await completeClient.query("SAVEPOINT achievements");
    try {
      unlockedAchievements = await evaluateAchievements(task.userId, completeClient);
      await completeClient.query("RELEASE SAVEPOINT achievements");
    } catch (achievementErr) {
      await completeClient.query("ROLLBACK TO SAVEPOINT achievements");
      console.error("[achievements] evaluation failed, session completed anyway:", achievementErr.message);
      captureException(achievementErr, externalId, { context: "route_tasks_complete_achievements" });
      unlockedAchievements = [];
    }

    // evaluateAchievements pays its loot inside the same transaction, which makes
    // the user row read earlier in this handler stale the moment anything unlocked.
    let finalUserRow = updatedUser.rows[0];
    if (unlockedAchievements.length > 0) {
      const refreshedUser = await completeClient.query("SELECT * FROM users WHERE id = $1", [task.userId]);
      if (refreshedUser.rows[0]) finalUserRow = refreshedUser.rows[0];
    }

    await completeClient.query("COMMIT");

    trackEvent(externalId, "session_completed", {
      duration_minutes: parseInt(task.durationMinutes) || 0,
      credited_minutes: creditableMinutes,
      overlap_minutes:  overlapMinutes,
      skill:            completedSkillName,
      xp_earned:        totalXpGained,
      credits_earned:   sessionCr,
      drop_rarity:      drop?.rarity ?? null,
      streak:           finalUserRow?.streak ?? 0,
      tier:             finalUserRow?.account_tier ?? 0,
      hour_of_day:      new Date().getHours(),
      leveled_up:       Boolean(leveledUp),
    });

    // Emitted separately so unlock rate and threshold tuning can be read without
    // unpacking arrays out of session events.
    for (const achievement of unlockedAchievements) {
      trackEvent(externalId, "achievement_unlocked", {
        key:      achievement.key,
        category: achievement.category,
        rarity:   achievement.lootRarity,
      });
    }

    // Lets every other event be segmented by tier and progression later.
    identifyUser(externalId, {
      tier:   finalUserRow?.account_tier ?? 0,
      level:  finalUserRow?.level ?? 1,
      streak: finalUserRow?.streak ?? 0,
    });

    // Push real-time patch to any connected SSE client before sending response
    pushUserPatch(externalId).catch(() => {});
    presenceMap.delete(externalId);
    broadcastPresence();

    res.json({
      success:          true,
      reward:           totalXpGained,
      credits_earned:   sessionCr,
      xp_earned:        totalXpGained,
      skill_name:       completedSkillName,
      user:             finalUserRow,
      achievements_unlocked: unlockedAchievements,
      drop,
      leveledUp,
      newLevel:         globalLevel,
      skillLeveledUp,
      skillHit99,
      newSkillLevel:    returnedSkillLevel,
      streak_bonus:     streakBonus,
      comeback_bonus:   comebackBonus,
      milestone:        milestoneClaimed,
      focus_milestones: focusMilestonesClaimed,
      total_focus_minutes: newTotalFocusMinutes,
      credited_minutes: creditableMinutes,
      overlap_minutes:  overlapMinutes,
      skill_milestone_credits: skillMilestoneCreditsEarned,
      neural_mult:      appliedNeuralMult,
      skill_progress:   skillProgress,
    });
  } catch (err) {
    await completeClient.query("ROLLBACK");
    console.error("TASK_COMPLETION_ERROR:", err.message);
    captureException(err, externalId, { route: "task_complete" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  } finally {
    completeClient.release();
  }
});

router.post("/api/tasks/:id/pause", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const taskRes = await client.query(
      `SELECT tasks.status, tasks.paused_at AS "pausedAt",
              tasks.pause_seconds_used AS "pauseSecondsUsed",
              COALESCE(users.account_tier, 0) AS "accountTier",
              COALESCE(users.role, 'FREE')    AS role
       FROM tasks
       JOIN users ON tasks.user_id::text = users.id::text
       WHERE tasks.id::text = $1 AND users.external_id::text = $2
       FOR UPDATE OF tasks`,
      [String(id), String(externalId)],
    );

    const task = taskRes.rows[0];
    if (!task) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "TASK_NOT_FOUND" });
    }
    if (task.status !== "ACTIVE") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "TASK_NOT_ACTIVE" });
    }
    if (task.pausedAt) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "TASK_ALREADY_PAUSED" });
    }

    const maxPauseSeconds = task.role === "ADMIN" ? Infinity : (TIER_MAX_PAUSE_SECONDS[task.accountTier] ?? 0);
    if (parseInt(task.pauseSecondsUsed) >= maxPauseSeconds) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "PAUSE_LIMIT_REACHED" });
    }

    const updateRes = await client.query(
      `UPDATE tasks SET paused_at = NOW() WHERE id::text = $1 RETURNING paused_at`,
      [String(id)],
    );

    await client.query("COMMIT");
    setPresencePaused(externalId, true);
    res.json({ paused_at: updateRes.rows[0].paused_at });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("TASK_PAUSE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_tasks_pause" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  } finally {
    client.release();
  }
});

router.post("/api/tasks/:id/resume", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const taskRes = await client.query(
      `SELECT tasks.paused_at AS "pausedAt",
              tasks.pause_seconds_used AS "pauseSecondsUsed",
              EXTRACT(EPOCH FROM (NOW() - tasks.paused_at))::int AS "elapsedSeconds",
              COALESCE(users.account_tier, 0) AS "accountTier",
              COALESCE(users.role, 'FREE')    AS role
       FROM tasks
       JOIN users ON tasks.user_id::text = users.id::text
       WHERE tasks.id::text = $1 AND users.external_id::text = $2
       FOR UPDATE OF tasks`,
      [String(id), String(externalId)],
    );
    // Locked so two simultaneous resumes cannot each add the paused time to the
    // deadline, which would extend a session by the pause twice.

    const task = taskRes.rows[0];
    if (!task) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "TASK_NOT_FOUND" });
    }
    if (!task.pausedAt) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "TASK_NOT_PAUSED" });
    }

    const maxPauseSeconds = task.role === "ADMIN" ? Infinity : (TIER_MAX_PAUSE_SECONDS[task.accountTier] ?? 0);
    const remainingAllowance = Math.max(0, maxPauseSeconds - parseInt(task.pauseSecondsUsed));
    const grantedSeconds = Math.max(0, Math.min(task.elapsedSeconds, remainingAllowance));

    const updateRes = await client.query(
      `UPDATE tasks
       SET paused_at = NULL,
           pause_seconds_used = pause_seconds_used + $2,
           deadline = deadline + ($2::text || ' seconds')::interval
       WHERE id::text = $1
       RETURNING deadline, pause_seconds_used`,
      [String(id), grantedSeconds],
    );

    await client.query("COMMIT");
    setPresencePaused(externalId, false);
    res.json({
      deadline: updateRes.rows[0].deadline,
      pause_seconds_used: updateRes.rows[0].pause_seconds_used,
      pause_seconds_remaining: maxPauseSeconds === Infinity
        ? null
        : Math.max(0, maxPauseSeconds - updateRes.rows[0].pause_seconds_used),
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("TASK_RESUME_ERROR:", err.message);
    captureException(err, externalId, { context: "route_tasks_resume" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  } finally {
    client.release();
  }
});

router.post("/api/tasks/:id/fail", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const contractRes = await client.query(
      `SELECT tasks.stake_amount, tasks.user_id, tasks.status, tasks.created_at,
              (NOW() >= tasks.deadline) AS deadline_passed,
              users.streak_shield,
              COALESCE(users.role, 'FREE') AS role
       FROM tasks
       JOIN users ON tasks.user_id::text = users.id::text
       WHERE tasks.id::text = $1 AND users.external_id::text = $2
       FOR UPDATE OF tasks`,
      [String(id), String(externalId)],
    );
    // Locked for the same reason as in the complete route: two simultaneous fails
    // would otherwise both pass the status check and each add a strike.

    if (contractRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).send("Mission not found");
    }
    const { stake_amount, user_id, status, created_at, deadline_passed, streak_shield, role } = contractRes.rows[0];

    if (status !== "ACTIVE") {
      await client.query("ROLLBACK");
      return res.status(400).send("Mission already processed");
    }

    const elapsedSeconds = (Date.now() - new Date(created_at).getTime()) / 1000;
    const inGrace = elapsedSeconds <= 60 || deadline_passed;

    await client.query("UPDATE tasks SET status = 'FAILED' WHERE id = $1", [id]);

    // How far in people quit is the useful part — abandoning at 10% is a "picked
    // the wrong length" problem, abandoning at 85% is a session-length problem.
    trackEvent(externalId, "session_abandoned", {
      elapsed_seconds: Math.round(elapsedSeconds),
      in_grace_period: inGrace,
      deadline_passed: Boolean(deadline_passed),
      shield_used:     Boolean(streak_shield) && !inGrace,
    });

    if (inGrace) {
      await client.query("COMMIT");
      pushUserPatch(externalId).catch(() => {});
      presenceMap.delete(externalId);
      broadcastPresence();
      return res.json({ streak_shield_used: false, grace_period: true });
    }

    // Shield absorbs the streak break — ELITE gets it auto-restored immediately.
    if (streak_shield) {
      const eliteAutoReplenish = role === "ELITE";
      const userUpdate = await client.query(
        `UPDATE users
         SET streak_shield = $1,
             strikes = COALESCE(strikes, 0) + 1
         WHERE id = $2
         RETURNING *`,
        [eliteAutoReplenish, user_id],
      );
      await client.query("COMMIT");
      pushUserPatch(externalId).catch(() => {});
      presenceMap.delete(externalId);
      broadcastPresence();
      return res.json({ ...userUpdate.rows[0], streak_shield_used: true, shield_replenished: eliteAutoReplenish });
    }

    const userUpdate = await client.query(
      `UPDATE users
       SET streak  = 0,
           strikes = COALESCE(strikes, 0) + 1
       WHERE id = $1
       RETURNING *`,
      [user_id],
    );

    await client.query("COMMIT");
    pushUserPatch(externalId).catch(() => {});
    presenceMap.delete(externalId);
    broadcastPresence();
    res.json({ ...userUpdate.rows[0], streak_shield_used: false });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("ABORT_SEQUENCE_FAILED:", err);
    captureException(err, externalId, { context: "route_tasks_fail" });
    res.status(500).send("ABORT_SEQUENCE_FAILED");
  } finally {
    client.release();
  }
});

// How a finished session went: a rating (1-3) and/or a short note. The app saves
// them in separate requests (rating on tap, note when its field loses focus), so
// each column is only touched when its own flag is true — a rating save can never
// wipe a note, and the other way round. One statement is enough: the join proves
// the task is the caller's, and status = 'SUCCESS' means only sessions that
// reached the reward screen can be reflected on. Nothing here changes XP or credits.
router.patch("/api/tasks/:id/reflection", requireAuth, mutationLimiter, async (req, res) => {
  const externalId = req.auth.userId;
  const parsed = parseReflectionInput(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const result = await pool.query(
      `UPDATE tasks
       SET reflection_rating = CASE WHEN $3::boolean THEN $4::smallint ELSE tasks.reflection_rating END,
           reflection_note   = CASE WHEN $5::boolean THEN $6::text     ELSE tasks.reflection_note   END
       FROM users
       WHERE tasks.id::text = $1
         AND tasks.user_id::text = users.id::text
         AND users.external_id::text = $2
         AND tasks.status = 'SUCCESS'
       RETURNING tasks.id`,
      [String(req.params.id), String(externalId), parsed.hasRating, parsed.rating, parsed.hasNote, parsed.note],
    );
    if (result.rowCount === 0) return res.status(404).json({ error: "TASK_NOT_FOUND" });

    // The number only. The note is personal text and never goes to analytics.
    if (parsed.hasRating) trackEvent(externalId, "session_reflected", { rating: parsed.rating });
    res.json({ success: true });
  } catch (err) {
    console.error("REFLECTION_SAVE_FAILED:", err.message);
    captureException(err, externalId, { route: "task_reflection" });
    res.status(500).json({ error: "REFLECTION_SAVE_FAILED" });
  }
});

module.exports = router;
