const { FOCUS_TASKS, pickFocusTask } = require("../lib/focusTogetherTasks.js");

const SKILL_NAMES = [
  "Resolve", "Logic Flow", "Creativity", "Discipline",
  "Vitality", "Momentum", "Nutrition", "Logistics",
  "Presence", "Recovery", "Learning", "Environment",
];

describe("the Focus Together task list", () => {
  it("covers every skill, and nothing else", () => {
    expect(Object.keys(FOCUS_TASKS).sort()).toEqual([...SKILL_NAMES].sort());
  });

  it("gives every skill at least four tasks, so repeat sessions vary", () => {
    for (const [skillName, tasks] of Object.entries(FOCUS_TASKS)) {
      expect({ skillName, count: tasks.length >= 4 }).toEqual({ skillName, count: true });
    }
  });

  // The title shows in capitals on the session screen, the reward card and the
  // Live Activity, so a long one wraps or gets cut off.
  it("keeps every task short enough to display", () => {
    const tooLong = Object.values(FOCUS_TASKS).flat().filter((task) => task.length > 40);
    expect(tooLong).toEqual([]);
  });

  it("has no blank or repeated task within a skill", () => {
    for (const tasks of Object.values(FOCUS_TASKS)) {
      expect(tasks.every((task) => task.trim().length > 0)).toBe(true);
      expect(new Set(tasks).size).toBe(tasks.length);
    }
  });
});

describe("pickFocusTask", () => {
  it("picks a skill, then one of that skill's own tasks", () => {
    const first = pickFocusTask(null, () => 0);
    expect(first).toEqual({ skillName: "Resolve", taskTitle: FOCUS_TASKS["Resolve"][0] });

    const last = pickFocusTask(null, () => 0.999);
    expect(last).toEqual({ skillName: "Environment", taskTitle: FOCUS_TASKS["Environment"].at(-1) });
  });

  it("always returns a task that belongs to the skill it returns", () => {
    for (let step = 0; step < 100; step++) {
      const { skillName, taskTitle } = pickFocusTask(null, () => step / 100);
      expect(FOCUS_TASKS[skillName]).toContain(taskTitle);
    }
  });

  // A re-roll that could land on the same skill would look like the button did nothing.
  it("never returns the skill it was told to leave out", () => {
    for (const excluded of SKILL_NAMES) {
      for (let step = 0; step < 100; step++) {
        const { skillName } = pickFocusTask(excluded, () => step / 100);
        expect(skillName).not.toBe(excluded);
      }
    }
  });

  it("can still return every other skill when one is left out", () => {
    const seen = new Set();
    for (let step = 0; step < 100; step++) seen.add(pickFocusTask("Resolve", () => step / 100).skillName);
    expect(seen.size).toBe(SKILL_NAMES.length - 1);
  });
});
