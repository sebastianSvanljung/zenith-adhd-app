const plural = (count, word) => `${count} ${word}${Number(count) === 1 ? "" : "s"}`;

function sessionExpiringCopy(taskTitle) {
  return {
    title: "Your reward expires soon",
    body:  `Collect your reward for "${taskTitle}" before the time runs out.`,
  };
}

function rewardExpiredCopy(taskTitle) {
  return {
    title: "Reward expired",
    body:  `"${taskTitle}" ran out of time before it was collected. Your next session is a fresh start.`,
  };
}

function halfwayCopy(taskTitle) {
  return {
    title: "Halfway",
    body:  `Half of "${taskTitle}" is done. Keep going.`,
  };
}

function streakAtRiskCopy(streak) {
  return {
    title: `${streak}-day streak`,
    body:  "One session before midnight keeps it going.",
  };
}

function weeklySummaryCopy({ sessionCount, totalMinutes, topSkill }) {
  const skillLine = topSkill ? ` Top skill: ${topSkill}.` : "";
  return {
    title: "Your week in focus",
    body:  `${plural(sessionCount, "session")}, ${plural(totalMinutes, "minute")}.${skillLine}`,
  };
}

function reengagementCopy() {
  return {
    title: "Pick up where you left off",
    body:  "Your skills have been sitting exactly where you left them. One session gets you back in it.",
  };
}

module.exports = {
  sessionExpiringCopy, rewardExpiredCopy, halfwayCopy, streakAtRiskCopy, weeklySummaryCopy, reengagementCopy,
};
