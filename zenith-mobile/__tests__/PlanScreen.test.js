import React from "react";
import { Alert } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import Purchases from "react-native-purchases";
import PlanScreen from "../src/screens/PlanScreen";
import { syncSubscription } from "../src/services/api";

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    getOfferings: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    showManageSubscriptions: jest.fn(),
  },
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/ScreenHeader", () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock("../src/services/api", () => ({ syncSubscription: jest.fn() }));

const mockAddNotification = jest.fn();
jest.mock("../src/context/TaskContext", () => ({ useTasks: () => ({ addNotification: mockAddNotification }) }));

const mockFetchUser = jest.fn(() => Promise.resolve());
const mockShowPurchasedPlan = jest.fn();
const mockShowPlanMoment = jest.fn();
let mockRole = "FREE";
jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({
    user: { role: mockRole },
    fetchUser: mockFetchUser,
    refreshToken: jest.fn(() => Promise.resolve()),
    showPurchasedPlan: mockShowPurchasedPlan,
    showPlanMoment: mockShowPlanMoment,
  }),
}));

const PRO_PACKAGE = { identifier: "pro_monthly", product: { identifier: "org.zenithapp.mobile.pro_monthly", title: "PRO", priceString: "4,99 €" } };
const PRO_INFO = { entitlements: { active: { pro: {} } } };

async function open(params) {
  await render(<PlanScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} route={{ params }} />);
}

async function buyPro() {
  await fireEvent.press(screen.getByLabelText("PRO, 4,99 € per month"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "FREE";
  Purchases.getOfferings.mockResolvedValue({ current: { availablePackages: [PRO_PACKAGE] } });
  syncSubscription.mockReturnValue(new Promise(() => {}));
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("buying a plan", () => {
  it("shows the plan the moment Apple confirms, without waiting for the server", async () => {
    Purchases.purchasePackage.mockResolvedValue({ customerInfo: PRO_INFO });
    await open();

    await buyPro();

    // The server never answers in this test, and the plan is on screen all the same.
    expect(mockShowPurchasedPlan).toHaveBeenCalledWith({ role: "PRO", accountTier: 1 });
    expect(mockShowPlanMoment).toHaveBeenCalledWith({ role: "PRO", fromRole: "FREE", source: "purchase" });
    expect(syncSubscription).toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("speaks up when Apple took the payment but reports no active plan", async () => {
    Purchases.purchasePackage.mockResolvedValue({ customerInfo: { entitlements: { active: {} } } });
    await open();

    await buyPro();

    expect(Alert.alert).toHaveBeenCalledWith("Payment received", expect.stringContaining("Restore purchases"));
    expect(mockShowPlanMoment).not.toHaveBeenCalled();
  });

  it("says a pending purchase is waiting for approval", async () => {
    Purchases.purchasePackage.mockRejectedValue({ code: "20" });
    await open();

    await buyPro();

    expect(Alert.alert).toHaveBeenCalledWith("Waiting for approval", expect.any(String));
    expect(mockShowPurchasedPlan).not.toHaveBeenCalled();
  });

  it("only notes that nothing was charged when the person cancels", async () => {
    Purchases.purchasePackage.mockRejectedValue({ userCancelled: true, code: "1" });
    await open();

    await buyPro();

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockAddNotification).toHaveBeenCalledWith({ type: "info", message: "Nothing was charged" });
  });

  it("reports a real failure", async () => {
    Purchases.purchasePackage.mockRejectedValue({ code: "2" });
    await open();

    await buyPro();

    expect(Alert.alert).toHaveBeenCalledWith("Purchase failed", expect.any(String));
  });
});

describe("restoring purchases", () => {
  const restore = async () => {
    await open();
    await act(async () => { await fireEvent.press(screen.getByLabelText("Restore purchases")); });
  };

  it("turns on a plan already paid for", async () => {
    Purchases.restorePurchases.mockResolvedValue({ entitlements: { active: { pro: { expirationDate: "2026-12-25T12:00:00Z", willRenew: true } } } });

    await restore();

    expect(mockShowPurchasedPlan).toHaveBeenCalledWith({ role: "PRO", accountTier: 1 });
    expect(mockShowPlanMoment).toHaveBeenCalledWith({ role: "PRO", fromRole: "FREE", source: "restore", endsAt: "2026-12-25T12:00:00Z", renews: true });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("says so when there is nothing to restore", async () => {
    Purchases.restorePurchases.mockResolvedValue({ entitlements: { active: {} } });

    await restore();

    expect(Alert.alert).toHaveBeenCalledWith("Nothing to restore", expect.any(String));
    expect(mockShowPurchasedPlan).not.toHaveBeenCalled();
  });

  it("says so when the App Store cannot be reached", async () => {
    Purchases.restorePurchases.mockRejectedValue(new Error("offline"));

    await restore();

    expect(Alert.alert).toHaveBeenCalledWith("Restore failed", expect.any(String));
  });
});

describe("what Your plan offers", () => {
  const ELITE_PACKAGE = { identifier: "elite_monthly", product: { identifier: "org.zenithapp.mobile.elite_monthly", title: "ELITE", priceString: "9,99 €" } };

  beforeEach(() => {
    Purchases.getOfferings.mockResolvedValue({ current: { availablePackages: [PRO_PACKAGE, ELITE_PACKAGE] } });
  });

  it("opens on the plan it was asked for", async () => {
    await open({ plan: "ELITE" });

    expect(screen.getByText("Tamiro ELITE")).toBeTruthy();
    expect(screen.getByLabelText("ELITE, 9,99 € per month")).toBeTruthy();
  });

  it("lets a PRO member manage PRO, or upgrade from the ELITE tab", async () => {
    mockRole = "PRO";
    await open();
    expect(screen.getByLabelText("Manage subscription")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("ELITE plan"));

    expect(screen.getByLabelText("Upgrade to ELITE, 9,99 € per month")).toBeTruthy();
  });

  it("gives an ELITE member nothing to buy", async () => {
    mockRole = "ELITE";
    await open();
    await fireEvent.press(screen.getByLabelText("PRO plan"));

    expect(screen.getByLabelText("Manage subscription")).toBeTruthy();
    expect(screen.queryByText("Get PRO")).toBeNull();
  });
});
