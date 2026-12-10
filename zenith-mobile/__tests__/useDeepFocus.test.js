import { AppState } from "react-native";
import { renderHook, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useDeepFocus, forgetDeepFocus } from "../src/hooks/useDeepFocus";
import { blockChosenApps, unblockApps, isBlocking, forgetChosenApps } from "../src/services/deepFocus";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
}));
jest.mock("../src/services/deepFocus", () => ({
  blockChosenApps: jest.fn(),
  pauseBlocking: jest.fn(),
  unblockApps: jest.fn(),
  isBlocking: jest.fn(),
  forgetChosenApps: jest.fn(),
}));

const deadline = new Date(Date.now() + 30 * 60 * 1000).toISOString();
const running = [{ id: 7, deadline, paused_at: null }];
const storedRecord = JSON.stringify({ sessionId: "7", turnedOff: false });

const render = (props) => renderHook(
  (currentProps) => useDeepFocus(currentProps),
  { initialProps: { contracts: running, contractsLoaded: true, maxPauseSeconds: 180, ...props } },
);

beforeEach(() => {
  jest.clearAllMocks();
  AsyncStorage.getItem.mockResolvedValue(storedRecord);
  isBlocking.mockReturnValue(false);
  jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
});

describe("useDeepFocus", () => {
  it("touches nothing before the sessions have loaded", async () => {
    isBlocking.mockReturnValue(true);
    await render({ contracts: [], contractsLoaded: false });

    expect(blockChosenApps).not.toHaveBeenCalled();
    expect(unblockApps).not.toHaveBeenCalled();
  });

  it("blocks again for a stored session after Tamiro restarts", async () => {
    await render();

    expect(blockChosenApps).toHaveBeenCalledWith(Date.parse(deadline));
  });

  it("unblocks and forgets the record when the session is gone", async () => {
    const { rerender } = await render();
    await act(async () => { await rerender({ contracts: [], contractsLoaded: true, maxPauseSeconds: 180 }); });

    expect(unblockApps).toHaveBeenCalledTimes(1);
    expect(AsyncStorage.removeItem).toHaveBeenCalledTimes(1);
  });

  it("lifts a block that no record accounts for", async () => {
    AsyncStorage.getItem.mockResolvedValue(null);
    isBlocking.mockReturnValue(true);
    await render();

    expect(unblockApps).toHaveBeenCalled();
  });

  it("leaves iOS alone when Deep Focus is not in use", async () => {
    AsyncStorage.getItem.mockResolvedValue(null);
    await render();

    expect(unblockApps).not.toHaveBeenCalled();
    expect(blockChosenApps).not.toHaveBeenCalled();
  });

  it("turns off for the session and remembers that", async () => {
    const { result } = await render();
    await act(async () => { result.current.turnOff(7); });

    expect(unblockApps).toHaveBeenCalled();
    expect(result.current.record).toEqual({ sessionId: "7", turnedOff: true });
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      "zenith_deep_focus_session",
      JSON.stringify({ sessionId: "7", turnedOff: true }),
    );
  });

  it("leaves the apps open when iOS refuses to block", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    blockChosenApps.mockImplementationOnce(() => { throw new Error("refused"); });
    await render();

    expect(unblockApps).toHaveBeenCalled();
    console.warn.mockRestore();
  });
});

describe("forgetDeepFocus", () => {
  it("clears the chosen apps and the stored session", async () => {
    await forgetDeepFocus();

    expect(forgetChosenApps).toHaveBeenCalled();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith("zenith_deep_focus_session");
  });
});

describe("useDeepFocus during a session", () => {
  it("reports a block iOS did not make", async () => {
    blockChosenApps.mockReturnValue(false);
    const { result } = await render();

    expect(result.current.blockFailed).toBe(true);
  });

  it("opens the apps when the session ends on screen", async () => {
    jest.useFakeTimers();
    await render({ contracts: [{ id: 7, deadline: new Date(Date.now() + 1000).toISOString(), paused_at: null }] });
    expect(unblockApps).not.toHaveBeenCalled();

    await act(async () => { jest.advanceTimersByTime(2000); });

    expect(unblockApps).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
