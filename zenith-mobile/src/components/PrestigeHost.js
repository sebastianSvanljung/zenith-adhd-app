import React, { useEffect, useState } from "react";
import { useUser } from "../context/UserContext";
import { useTasks } from "../context/TaskContext";
import { useTheme } from "../context/ThemeContext";
import { prestigeSkill } from "../services/api";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { prestigeButtonColor } from "../utils/skillCardLook";
import PrestigeSheet from "./PrestigeSheet";

// How long after the confirmation sheet starts to fade out the celebration opens: the
// sheet's own fade plus a short settle.
const CELEBRATION_AFTER_SHEET_MS = 700;

// The sheet for one skill. It keeps the skill as it was when the sheet opened: confirming
// refetches the user, which puts the skill back to level 1 while the sheet is still fading.
function SheetForSkill({ skill, hasEverPrestiged, onClose }) {
  const { fetchUser, refreshToken, markAchievementsUnseen } = useUser();
  const { addNotification, setPrestigeData } = useTasks();
  const { accentColor } = useTheme();
  const [opened] = useState(() => ({ skill, hasEverPrestiged }));
  const skillName = opened.skill.skill_name;
  const color     = SKILL_COLORS[skillName.toUpperCase()] ?? accentColor ?? COLORS.accent;

  const confirmPrestige = async () => {
    try {
      await refreshToken();
      const res = await prestigeSkill(skillName);
      if (!res.data?.success) return { ok: false };

      fetchUser();
      const achievements = res.data.achievements_unlocked ?? [];
      if (achievements.length > 0) markAchievementsUnseen();

      const prestigeLevel = res.data.skill?.prestige_level ?? 1;
      // The sheet fades out first, then the celebration opens, so iOS is never asked to
      // open one modal while the other is still sliding away.
      setTimeout(() => setPrestigeData({
        skillName,
        prestigeLevel,
        previousPrestigeLevel: prestigeLevel - 1,
        creditReward:          res.data.drop?.credits_earned ?? 0,
        redzoneImmunity:       Boolean(res.data.redzoneImmunity),
        achievements,
      }), CELEBRATION_AFTER_SHEET_MS);
      return { ok: true };
    } catch (error) {
      if (error.response?.data?.error === "REQUIREMENTS_NOT_MET") {
        fetchUser();
        addNotification({ type: "info", message: `${skillName} is already prestiged` });
        return { ok: false, close: true };
      }
      addNotification({ type: "error", message: "Couldn't prestige", detail: "Try again in a moment" });
      return { ok: false, message: "That did not go through. Try again" };
    }
  };

  return (
    <PrestigeSheet
      skill={opened.skill}
      color={color}
      buttonColor={prestigeButtonColor(color, accentColor ?? COLORS.accent)}
      hasEverPrestiged={opened.hasEverPrestiged}
      onConfirm={confirmPrestige}
      onClose={onClose}
    />
  );
}

/**
 * The one place the Prestige confirmation sheet is shown, above every screen, so both a
 * skill card and the level 99 card can open it with `openPrestige(skillName)`.
 */
export default function PrestigeHost() {
  const { user, fetchUser } = useUser();
  const { prestigeSkillName, closePrestige } = useTasks();
  const skills = user?.mastery ?? [];
  const skill  = prestigeSkillName
    ? skills.find(entry => entry.skill_name?.toUpperCase() === prestigeSkillName.toUpperCase())
    : null;
  const isMissingSkill = Boolean(prestigeSkillName) && !skill;

  // Never guess a skill's prestige count: the sheet would state the wrong perks.
  useEffect(() => {
    if (isMissingSkill) fetchUser();
  }, [isMissingSkill]);

  if (!skill) return null;

  return (
    <SheetForSkill
      key={prestigeSkillName}
      skill={skill}
      hasEverPrestiged={skills.some(entry => (entry.prestige_level ?? 0) > 0)}
      onClose={closePrestige}
    />
  );
}
