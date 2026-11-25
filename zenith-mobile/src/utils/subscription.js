// What the app does around an Apple purchase.
//
// Apple's confirmation, which RevenueCat hands back as customer info, already says what was
// bought, so the app shows the plan from that at once. The server hears about a purchase a
// moment later, so it is then asked to catch up.

// RevenueCat's error codes (PURCHASES_ERROR_CODE) arrive as strings.
const ALREADY_PURCHASED_CODE = "6";
const NETWORK_ERROR_CODE     = "10";
const PAYMENT_PENDING_CODE   = "20";

// How long to wait before each further attempt to have the server confirm a plan, in ms.
export const CONFIRM_RETRY_DELAYS_MS = [1000, 2000, 3000, 4000, 5000];

/**
 * The paid plan that is active according to Apple, or null if there is none.
 * Entitlement names are compared without regard to case: RevenueCat has them as "pro" and "elite".
 *
 * @param {{ entitlements?: { active?: Record<string, unknown> } } | null | undefined} customerInfo
 * @returns {{ role: "PRO" | "ELITE", accountTier: number } | null}
 */
export function planFromCustomerInfo(customerInfo) {
  const activeNames = Object.keys(customerInfo?.entitlements?.active ?? {}).map(name => name.toUpperCase());
  if (activeNames.includes("ELITE")) return { role: "ELITE", accountTier: 2 };
  if (activeNames.includes("PRO"))   return { role: "PRO", accountTier: 1 };
  return null;
}

/**
 * When the paid period of a plan ends, as Apple reports it, and whether it renews after that.
 * Taken from Apple and never counted from the purchase: a month is not always 30 days.
 *
 * @param {{ entitlements?: { active?: Record<string, { expirationDate?: string | null, willRenew?: boolean }> } } | null | undefined} customerInfo
 * @param {"PRO" | "ELITE"} role
 * @returns {{ endsAt: string | null, renews: boolean }}
 */
export function planPeriod(customerInfo, role) {
  const active = customerInfo?.entitlements?.active ?? {};
  const name = Object.keys(active).find(key => key.toUpperCase() === role);
  const entitlement = name ? active[name] : null;
  return { endsAt: entitlement?.expirationDate ?? null, renews: Boolean(entitlement?.willRenew) };
}

/**
 * The user as the app should show them: raised to the plan just bought, if the server's copy has
 * not caught up yet. It only ever raises, so it can never hide a plan the server already knows of.
 *
 * @template {{ role?: string, account_tier?: number } | null} User
 * @param {User} user
 * @param {{ role: string, accountTier: number } | null} plan
 * @returns {User}
 */
export function withPurchasedPlan(user, plan) {
  if (!user || !plan || (user.account_tier ?? 0) >= plan.accountTier) return user;
  return { ...user, role: plan.role, account_tier: plan.accountTier };
}

/**
 * What to tell someone when a purchase did not simply succeed, or null when they cancelled,
 * which needs no message.
 *
 * @param {{ code?: string | number, userCancelled?: boolean | null } | null | undefined} error
 * @returns {{ kind: "pending" | "owned" | "failed", title: string, message: string } | null}
 */
export function describePurchaseError(error) {
  if (error?.userCancelled) return null;
  const code = String(error?.code ?? "");

  if (code === PAYMENT_PENDING_CODE) {
    return { kind: "pending", title: "Waiting for approval", message: "Apple asked someone to approve this purchase. Your plan turns on once they say yes." };
  }
  if (code === ALREADY_PURCHASED_CODE) {
    return { kind: "owned", title: "You already have this plan", message: "Tap Restore purchases to turn it on here." };
  }
  if (code === NETWORK_ERROR_CODE) {
    return { kind: "failed", title: "No connection", message: "Check your connection and try again. If you were charged, tap Restore purchases." };
  }
  return { kind: "failed", title: "Purchase failed", message: "Please try again. If you were charged, tap Restore purchases." };
}

/** @param {number} milliseconds */
function pause(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

/**
 * Asks the server to check the plan with RevenueCat until it agrees, or the attempts run out.
 * A failed attempt is not an error: the next one, or RevenueCat's own message to the server,
 * will settle it.
 *
 * @param {{ plan: { accountTier: number }, sync: () => Promise<{ data?: { account_tier?: number } }>, wait?: (milliseconds: number) => Promise<unknown> }} input
 * @returns {Promise<boolean>} whether the server confirmed the plan
 */
export async function confirmPlanWithServer({ plan, sync, wait = pause }) {
  for (let attempt = 0; attempt <= CONFIRM_RETRY_DELAYS_MS.length; attempt++) {
    try {
      const response = await sync();
      if ((response?.data?.account_tier ?? 0) >= plan.accountTier) return true;
    } catch {
      // Try again after the next pause.
    }
    if (attempt < CONFIRM_RETRY_DELAYS_MS.length) await wait(CONFIRM_RETRY_DELAYS_MS[attempt]);
  }
  return false;
}
