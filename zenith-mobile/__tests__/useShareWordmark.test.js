import { renderHook, act } from "@testing-library/react-native";
import { useShareWordmark } from "../src/hooks/useShareWordmark";
import { shareViewAsImage } from "../src/utils/shareCard";

jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe("useShareWordmark", () => {
  it("keeps the wordmark hidden while the card is just being looked at", async () => {
    const { result } = await renderHook(() => useShareWordmark());

    expect(result.current.wordmarkVisible).toBe(false);
  });

  it("shows the wordmark while the picture is taken, then hides it again", async () => {
    let wordmarkDuringCapture = null;
    const { result } = await renderHook(() => useShareWordmark());
    shareViewAsImage.mockImplementation(async () => { wordmarkDuringCapture = "captured"; });

    await act(async () => { await result.current.shareWithWordmark({ current: null }, "Share your drop"); });

    expect(wordmarkDuringCapture).toBe("captured");
    expect(shareViewAsImage).toHaveBeenCalledWith({ current: null }, "Share your drop");
    expect(result.current.wordmarkVisible).toBe(false);
  });

  it("hides the wordmark again even when sharing fails", async () => {
    const { result } = await renderHook(() => useShareWordmark());
    shareViewAsImage.mockRejectedValue(new Error("no share sheet"));

    await act(async () => { await result.current.shareWithWordmark({ current: null }, "Share").catch(() => {}); });

    expect(result.current.wordmarkVisible).toBe(false);
  });
});
