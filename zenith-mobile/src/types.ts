import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

// One of the Ionicons glyph names (a union of every valid name, not just a string).
export type IoniconName = ComponentProps<typeof Ionicons>["name"];

// ── Zenith shared types ───────────────────────────────────────────────────────

// Database ids are numbers, but some screens hold them as strings, so both are accepted.
export type Id = number | string;

export type Role = "FREE" | "PRO" | "ELITE";

export type Rarity = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";

export type TaskStatus = "ACTIVE" | "SUCCESS" | "FAILED";

// ── Skill mastery entry (one row per skill per user) ─────────────────────────
export type UserSkill = {
  id: number;
  skill_id: number;
  skill_name: string;
  current_xp: number;
  current_level: number;
  next_level_xp: number;
  prestige_level: number;
};

// ── User (full object returned by the API and SSE patch) ─────────────────────
export type User = {
  id: number;
  system_credits: number;
  xp: number;
  level: number;
  total_xp: number;
  streak: number;
  account_tier: number;
  role: Role;
  daily_challenge_claimed_date: string | null;
  has_seen_onboarding: boolean;
  mastery: UserSkill[];
};

// ── Task (active session contract) ───────────────────────────────────────────
export type Task = {
  id: number;
  taskName: string;
  durationMinutes: number;
  stakeAmount: number;
  userId: number;
  status: TaskStatus;
  skill_id: number | null;
  skill_name: string | null;
  deadline: string;
  deadlinePassed: boolean;
  secondsRemaining: number;
};

// ── Loot drop (returned on session completion) ────────────────────────────────
export type LootDrop = {
  rarity: Rarity;
  credits_earned: number;
};

export type SkillProgress = {
  level_before: number;
  level_after: number;
  fraction_before: number;
  fraction_after: number;
};

// ── Session completion response ───────────────────────────────────────────────
export type CompleteTaskResponse = {
  success: boolean;
  reward: number;
  credits_earned: number;
  xp_earned: number;
  skill_name: string | null;
  user: User;
  drop: LootDrop | null;
  leveledUp: boolean;
  newLevel: number;
  // The Neural Clock multiplier that was actually applied to skill XP, or null
  // when the session had no skill.
  neural_mult: number | null;
  // Where the skill's bar was and is now, as 0–1 fractions of its level — null
  // when the session had no skill.
  skill_progress: SkillProgress | null;
};
