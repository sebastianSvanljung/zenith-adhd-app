import { renderHook, act } from "@testing-library/react-native";
import { useLaunchVeil } from "../src/hooks/useLaunchVeil";
import {
  launchHandoffMs,
  LAUNCH_VEIL_MS, LAUNCH_VEIL_REDUCED_MS, LAUNCH_VEIL_MIN_VISIBLE_MS,
} from "../src/utils/launchTone";

let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => mockReduceMotion }));

beforeEach(() => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-11-23T10:00:00Z"));
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function showFor(milliseconds, options = {}) {
  const hook = await renderHook(({ showing }) => useLaunchVeil(showing), { initialProps: { showing: true } });
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
  if (options.reduceMotion) mockReduceMotion = true;
  return hook;
}

describe("launchHandoffMs", () => {
  it("is the full hand-off for a launch screen that was really seen", () => {
    expect(launchHandoffMs({ visibleMs: 1500, reduceMotion: false })).toBe(LAUNCH_VEIL_MS);
  });

  it("is only a 150 ms melt with Reduce Motion", () => {
    expect(launchHandoffMs({ visibleMs: 1500, reduceMotion: true })).toBe(LAUNCH_VEIL_REDUCED_MS);
  });

  it("is nothing for a launch screen too brief to be seen", () => {
    expect(launchHandoffMs({ visibleMs: LAUNCH_VEIL_MIN_VISIBLE_MS - 1, reduceMotion: false })).toBe(0);
    expect(launchHandoffMs({ visibleMs: LAUNCH_VEIL_MIN_VISIBLE_MS, reduceMotion: false })).toBe(LAUNCH_VEIL_MS);
  });
});

describe("useLaunchVeil", () => {
  it("is false while the launch screen is showing", async () => {
    const { result } = await renderHook(() => useLaunchVeil(true));

    expect(result.current).toBe(false);
  });

  it("is true in the very render the app becomes ready, so the app is never bare for a frame", async () => {
    const { result, rerender } = await showFor(1500);

    await rerender({ showing: false });

    expect(result.current).toBe(true);
  });

  it("ends after the hand-off", async () => {
    const { result, rerender } = await showFor(1500);
    await rerender({ showing: false });

    await act(async () => { jest.advanceTimersByTime(LAUNCH_VEIL_MS + 10); });

    expect(result.current).toBe(false);
  });

  it("is never true for an app that never showed the launch screen", async () => {
    const { result } = await renderHook(() => useLaunchVeil(false));

    expect(result.current).toBe(false);
  });

  it("is not true after a launch screen too brief to be seen", async () => {
    const { result, rerender } = await showFor(120);

    await rerender({ showing: false });

    expect(result.current).toBe(false);
  });

  it("lasts only 150 ms with Reduce Motion", async () => {
    mockReduceMotion = true;
    const { result, rerender } = await showFor(1500);
    await rerender({ showing: false });
    expect(result.current).toBe(true);

    await act(async () => { jest.advanceTimersByTime(LAUNCH_VEIL_REDUCED_MS + 10); });

    expect(result.current).toBe(false);
  });

  it("stops at once if the launch screen is needed again", async () => {
    const { result, rerender } = await showFor(1500);
    await rerender({ showing: false });

    await rerender({ showing: true });

    expect(result.current).toBe(false);
  });
});
