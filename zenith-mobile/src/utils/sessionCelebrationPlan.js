// Decides what a finished session's celebration moments should do — the
// level-up/skill99 modal, a streak-milestone modal, a streak-day toast, an
// overlap toast — so none of them ever visibly stack on top of each other.
// Plain function, no React or app imports, CommonJS, so the backend's Jest can
// test every rule (see backend/tests/sessionCelebrationPlan.test.js), the same
// way skillCardLook.js is tested. TaskContext.js calls this and just acts on
// what it returns; this file owns none of the actual setState/addNotification
// calls, only the sequencing decision.
//
// A level-up/skill99 modal and a streak-milestone modal never show at the same
// time — the milestone queues to fire after the level-up modal clears, read
// off `milestone.queued`. A toast (streak-day, overlap-session) is held back
// behind whichever modal is about to be showing, read off `.deferred`, so it
// can never render over it.
function planSessionCelebrations({
  skillHit99, leveledUp, milestone,
  streakIncreased, hasOverlap,
}) {
  const hasLevelModal     = Boolean(skillHit99 || leveledUp);
  const hasMilestoneModal = Boolean(milestone);
  const modalShowing      = hasLevelModal || hasMilestoneModal;

  return {
    levelModal:   hasLevelModal ? (skillHit99 ? "skill99" : "totalLevelUp") : null,
    // A milestone modal already covers the streak news itself, so a plain
    // streak-day toast is skipped entirely whenever one is showing — never
    // just deferred, since the two would say the same thing twice.
    milestone:    hasMilestoneModal ? { queued: hasLevelModal } : null,
    streakToast:  (streakIncreased && !hasMilestoneModal) ? { deferred: hasLevelModal } : null,
    overlapToast: hasOverlap ? { deferred: modalShowing } : null,
  };
}

module.exports = { planSessionCelebrations };
