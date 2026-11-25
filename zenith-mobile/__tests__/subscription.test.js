import {
  planFromCustomerInfo, planPeriod, withPurchasedPlan, describePurchaseError, confirmPlanWithServer, CONFIRM_RETRY_DELAYS_MS,
} from "../src/utils/subscription";

const info = (...names) => ({ entitlements: { active: Object.fromEntries(names.map(name => [name, {}])) } });

describe("planFromCustomerInfo", () => {
  it("reads the entitlements as RevenueCat names them, in lower case", () => {
    expect(planFromCustomerInfo(info("pro"))).toEqual({ role: "PRO", accountTier: 1 });
    expect(planFromCustomerInfo(info("elite"))).toEqual({ role: "ELITE", accountTier: 2 });
  });

  it("does not depend on the case", () => {
    expect(planFromCustomerInfo(info("PRO"))).toEqual({ role: "PRO", accountTier: 1 });
  });

  it("takes the higher plan when both are active", () => {
    expect(planFromCustomerInfo(info("pro", "elite"))).toEqual({ role: "ELITE", accountTier: 2 });
  });

  it("is null with no active plan, or no information at all", () => {
    expect(planFromCustomerInfo(info())).toBeNull();
    expect(planFromCustomerInfo(undefined)).toBeNull();
  });
});

describe("planPeriod", () => {
  const customerInfo = { entitlements: { active: { pro: { expirationDate: "2026-12-25T12:00:00Z", willRenew: true } } } };

  it("reads the end date and renewal Apple reports for that plan", () => {
    expect(planPeriod(customerInfo, "PRO")).toEqual({ endsAt: "2026-12-25T12:00:00Z", renews: true });
  });

  it("knows nothing about a plan that is not active", () => {
    expect(planPeriod(customerInfo, "ELITE")).toEqual({ endsAt: null, renews: false });
    expect(planPeriod(undefined, "PRO")).toEqual({ endsAt: null, renews: false });
  });
});

describe("withPurchasedPlan", () => {
  const free = { id: 1, role: "FREE", account_tier: 0 };

  it("raises the user to the plan just bought", () => {
    expect(withPurchasedPlan(free, { role: "PRO", accountTier: 1 })).toEqual({ id: 1, role: "PRO", account_tier: 1 });
  });

  it("never lowers a plan the server already knows about", () => {
    const elite = { id: 1, role: "ELITE", account_tier: 2 };

    expect(withPurchasedPlan(elite, { role: "PRO", accountTier: 1 })).toBe(elite);
  });

  it("changes nothing without a user or a plan", () => {
    expect(withPurchasedPlan(null, { role: "PRO", accountTier: 1 })).toBeNull();
    expect(withPurchasedPlan(free, null)).toBe(free);
  });
});

describe("describePurchaseError", () => {
  it("says nothing when the person cancelled", () => {
    expect(describePurchaseError({ userCancelled: true, code: "1" })).toBeNull();
  });

  it("calls a pending purchase waiting, never failed", () => {
    const problem = describePurchaseError({ code: "20" });

    expect(problem.kind).toBe("pending");
    expect(problem.title).toBe("Waiting for approval");
    expect(`${problem.title} ${problem.message}`).not.toMatch(/fail/i);
  });

  it("points to Restore purchases when the plan is already owned", () => {
    expect(describePurchaseError({ code: "6" }).message).toMatch(/Restore purchases/);
  });

  it("tells someone with no connection, or an unknown error, what to do next", () => {
    expect(describePurchaseError({ code: "10" }).title).toBe("No connection");
    expect(describePurchaseError({ code: "2" }).message).toMatch(/Restore purchases/);
  });
});

describe("confirmPlanWithServer", () => {
  const plan = { accountTier: 1 };
  const wait = jest.fn(() => Promise.resolve());
  beforeEach(() => wait.mockClear());

  it("stops as soon as the server agrees", async () => {
    const sync = jest.fn().mockResolvedValue({ data: { account_tier: 1 } });

    await expect(confirmPlanWithServer({ plan, sync, wait })).resolves.toBe(true);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it("keeps asking through an error and a stale answer", async () => {
    const sync = jest.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ data: { account_tier: 0 } })
      .mockResolvedValue({ data: { account_tier: 1 } });

    await expect(confirmPlanWithServer({ plan, sync, wait })).resolves.toBe(true);
    expect(sync).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last pause", async () => {
    const sync = jest.fn().mockResolvedValue({ data: { account_tier: 0 } });

    await expect(confirmPlanWithServer({ plan, sync, wait })).resolves.toBe(false);
    expect(sync).toHaveBeenCalledTimes(CONFIRM_RETRY_DELAYS_MS.length + 1);
  });
});
