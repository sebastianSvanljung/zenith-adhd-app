// What a scheduled Focus Together session gets assigned: one skill and one task
// that fits it, the same for both people. The app can't check what anyone actually
// does, so this is a suggestion that gives the session a shared point, not a rule.
//
// Edit freely. Keys are skill names as they appear in the skills table (matched
// ignoring case). Keep each task short: it shows in capitals on the session screen,
// the reward card and the Live Activity, and it should stretch from a 5 minute
// session to a 2 hour one ("as far as you get").
const FOCUS_TASKS = {
  "Resolve": [
    "The task you've been putting off",
    "Answer the message you're avoiding",
    "Finish something half done",
    "Make that call you've been dodging",
  ],
  "Logic Flow": [
    "Break a big task into small steps",
    "Research before you decide",
    "Untangle one tricky problem",
    "Plan tomorrow, step by step",
  ],
  "Creativity": [
    "Draw or doodle, anything",
    "Write something, badly is fine",
    "Sketch out an idea you've had",
    "Make something with your hands",
  ],
  "Discipline": [
    "Do the habit you keep skipping",
    "Stick to your routine for one block",
    "Set up tomorrow's routine",
    "Boring thing first",
  ],
  "Vitality": [
    "Stretch it out",
    "A workout, any size",
    "A brisk walk outside",
    "A few sets of strength work",
  ],
  "Momentum": [
    "Five tiny tasks, back to back",
    "Clear the small stuff",
    "Quick wins only",
    "Tick off the easy ones",
  ],
  "Nutrition": [
    "Cook something proper",
    "Meal prep a few portions",
    "Plan this week's meals",
    "Prep a healthy snack",
  ],
  "Logistics": [
    "Book that appointment",
    "Pack a bag for tomorrow",
    "Sort out your week's schedule",
    "Deal with that bill or form",
  ],
  "Presence": [
    "Journal what's on your mind",
    "Meditate, just breathe",
    "Sit still, no input",
    "Drink your tea, slowly",
  ],
  "Recovery": [
    "A real break, no work",
    "Rest with your eyes closed",
    "Wind down for the night",
    "Decompress with something slow",
  ],
  "Learning": [
    "Study one topic",
    "Read a few chapters",
    "Take one lesson of a course",
    "Practise a skill you're building",
  ],
  "Environment": [
    "Clear your desk",
    "Tidy one room",
    "Declutter one drawer or shelf",
    "Reset the kitchen",
  ],
};

// Picks a skill at random (each equally likely), then one of its tasks. A re-roll
// passes the current skill so the result is always a visibly different session.
// `random` is a parameter only so tests can steer the pick.
function pickFocusTask(excludeSkillName = null, random = Math.random) {
  const skillNames = Object.keys(FOCUS_TASKS).filter((name) => name !== excludeSkillName);
  const skillName = skillNames[Math.floor(random() * skillNames.length)];
  const tasks = FOCUS_TASKS[skillName];
  const taskTitle = tasks[Math.floor(random() * tasks.length)];
  return { skillName, taskTitle };
}

module.exports = { FOCUS_TASKS, pickFocusTask };
