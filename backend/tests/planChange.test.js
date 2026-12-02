jest.mock("../analytics.js", () => ({ track: jest.fn() }));

const { track } = require("../analytics.js");
const { trackPlanChange } = require("../lib/planChange.js");

beforeEach(() => { track.mockClear(); });

describe("trackPlanChange", () => {
  it.each([
    ["FREE",  "PRO",   "subscribed"],
    ["FREE",  "ELITE", "subscribed"],
    ["PRO",   "ELITE", "switched"],
    ["ELITE", "PRO",   "switched"],
    ["PRO",   "FREE",  "ended"],
    ["ELITE", "FREE",  "ended"],
  ])("reports %s to %s as %s", (roleBefore, roleAfter, cause) => {
    trackPlanChange("user_one", roleBefore, roleAfter);

    expect(track).toHaveBeenCalledWith("user_one", "plan_changed", { to: roleAfter, cause });
  });

  it.each(["FREE", "PRO", "ELITE"])("reports nothing when the plan stays %s", (role) => {
    trackPlanChange("user_one", role, role);

    expect(track).not.toHaveBeenCalled();
  });

  it("reports nothing when the account has no stored plan", () => {
    trackPlanChange("user_one", null, "PRO");

    expect(track).not.toHaveBeenCalled();
  });
});
