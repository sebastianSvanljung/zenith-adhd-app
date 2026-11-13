import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react-native";
import ShopScreen from "../src/screens/ShopScreen";

const mockPurchaseCosmetic = jest.fn();
const mockPreviewTheme     = jest.fn();
const mockSetActiveTheme   = jest.fn();
const mockFetchUser        = jest.fn();
const mockRefreshToken     = () => Promise.resolve();
const mockShopState        = { credits: 5000 };

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/components/SoftGlow", () => ({ __esModule: true, default: ({ children }) => children }));

jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({
    user: { id: "user_1", system_credits: mockShopState.credits, streak: 0 },
    fetchUser: mockFetchUser,
    refreshToken: mockRefreshToken,
  }),
}));

jest.mock("../src/context/ThemeContext", () => ({
  THEME_DATA: {
    default: { accent: "#22d3ee", skyCore: "#03060b" },
    cobalt:  { accent: "#3b82f6", skyCore: "#030712" },
  },
  useTheme: () => ({
    activeTheme: "default",
    setActiveTheme: mockSetActiveTheme,
    previewTheme: mockPreviewTheme,
    accentColor: "#22d3ee",
  }),
}));

jest.mock("../src/services/api", () => ({
  fetchShopState: () => Promise.resolve({ data: { owned: [] } }),
  purchaseCosmetic: (themeId) => mockPurchaseCosmetic(themeId),
  purchaseConsumable: jest.fn(),
}));

const PREVIEW_LASTS_MS = 10000;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockShopState.credits = 5000;
  mockPurchaseCosmetic.mockResolvedValue({});
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function openShopAndPreviewCobalt() {
  await render(<ShopScreen />);
  const cobaltTile = await screen.findByLabelText("Preview Cobalt theme, 4500 Credits");
  await fireEvent.press(cobaltTile);
}

describe("ShopScreen theme previews", () => {
  it("previews a theme you can afford when its tile is tapped, without spending credits", async () => {
    await openShopAndPreviewCobalt();

    expect(mockPreviewTheme).toHaveBeenCalledWith("cobalt");
    expect(mockPurchaseCosmetic).not.toHaveBeenCalled();
    expect(screen.getByText("Previewing Cobalt, tap it again to exit")).toBeTruthy();
  });

  it("buys the previewed theme only when the Buy button in the preview banner is pressed", async () => {
    await openShopAndPreviewCobalt();

    await fireEvent.press(screen.getByLabelText("Buy Cobalt theme for 4500 credits"));

    await waitFor(() => expect(mockPurchaseCosmetic).toHaveBeenCalledWith("cobalt"));
    expect(mockSetActiveTheme).toHaveBeenCalledWith("cobalt");
    expect(screen.queryByText(/Previewing/)).toBeNull();
  });

  it("does not let the preview timer switch the app back to the old theme after a purchase", async () => {
    await openShopAndPreviewCobalt();

    await fireEvent.press(screen.getByLabelText("Buy Cobalt theme for 4500 credits"));
    await waitFor(() => expect(mockSetActiveTheme).toHaveBeenCalledWith("cobalt"));
    await act(async () => {
      jest.advanceTimersByTime(PREVIEW_LASTS_MS + 1000);
    });

    expect(mockPreviewTheme).toHaveBeenCalledTimes(1);
  });

  it("previews a theme you cannot afford, with no Buy button", async () => {
    mockShopState.credits = 100;
    await render(<ShopScreen />);

    const cobaltTile = await screen.findByLabelText("Preview Cobalt theme, 4500 Credits, not enough credits");
    await fireEvent.press(cobaltTile);

    expect(mockPreviewTheme).toHaveBeenCalledWith("cobalt");
    expect(screen.queryByLabelText(/^Buy Cobalt/)).toBeNull();
  });
});
