// What a running session says it will pay, read from the estimate the server sends
// with it (`estimated_xp` and `estimated_skill_xp`, worked out by the same function
// that pays the session).
//
// When the server sent no estimate (an older server, or a failed lookup), the answer
// is "not known", never a guess: the label is a dash and the skill part is 0, because
// a number that turns out wrong is worse than none.
//
// Plain functions with no React imports, CommonJS, so the backend's Jest can test them
// (see backend/tests/estimatedXp.test.js).

function readXp(value) {
  if (value === null || value === undefined || value === "") return null;
  const xp = Number(value);
  return Number.isFinite(xp) && xp >= 0 ? xp : null;
}

/** "+675 XP", or "—" when there is no estimate. */
function estimatedXpLabel(contract) {
  const xp = readXp(contract?.estimated_xp);
  return xp === null ? "—" : `+${xp} XP`;
}

/** The part of the estimate that goes into the skill, for the skill bar preview. */
function estimatedSkillXp(contract) {
  return readXp(contract?.estimated_skill_xp) ?? 0;
}

module.exports = { estimatedXpLabel, estimatedSkillXp };
