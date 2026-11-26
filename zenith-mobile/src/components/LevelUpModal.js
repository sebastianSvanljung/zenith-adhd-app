import React from "react";
import RankUpModal from "./RankUpModal";
import MilestoneModal from "./MilestoneModal";
import SkillMasteredModal from "./SkillMasteredModal";

// Shows whichever celebration `data` describes; nothing when it is null.
export default function LevelUpModal({ data, onDismiss, onPrestigeNow }) {
  if (data?.type === "totalLevelUp") return <RankUpModal data={data} onDismiss={onDismiss} />;
  if (data?.type === "milestone") return <MilestoneModal data={data} onDismiss={onDismiss} />;
  if (data?.type === "skill99") return <SkillMasteredModal data={data} onDismiss={onDismiss} onPrestigeNow={onPrestigeNow} />;
  return null;
}
