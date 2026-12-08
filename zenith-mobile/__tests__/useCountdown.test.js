import { renderHook, act } from "@testing-library/react-native";
import { useCountdown } from "../src/hooks/useCountdown";

const START = Date.parse("2026-12-08T10:00:00Z");
const at = seconds => new Date(START + seconds * 1000).toISOString();

const pass = async milliseconds => {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
};

const countdown = (props = {}) =>
  renderHook(current => useCountdown(current), {
    initialProps: { deadline: at(60), fallbackSeconds: 1500, ...props },
  });

beforeEach(() => jest.useFakeTimers({ now: START }));
afterEach(() => jest.useRealTimers());

describe("useCountdown", () => {
  it("follows the clock when ticks arrive late", async () => {
    const { result } = await countdown();
    expect(result.current).toBe(60);

    jest.setSystemTime(START + 5000);
    await pass(1000);

    expect(result.current).toBe(54);
  });

  it("reaches zero at the deadline and says so once", async () => {
    const onFinished = jest.fn();
    const { result } = await countdown({ deadline: at(2), onFinished });

    await pass(1000);
    expect(onFinished).not.toHaveBeenCalled();

    await pass(1000);
    await pass(5000);

    expect(result.current).toBe(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the session was already over on opening", async () => {
    const onFinished = jest.fn();
    const { result } = await countdown({ deadline: at(-30), onFinished });

    await pass(2000);

    expect(result.current).toBe(0);
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("holds still while paused and picks up the new deadline on resume", async () => {
    const { result, rerender } = await countdown({ pausedAt: at(-10) });
    expect(result.current).toBe(70);

    await pass(20000);
    expect(result.current).toBe(70);

    await act(async () => { await rerender({ deadline: at(90), pausedAt: null, fallbackSeconds: 1500 }); });

    expect(result.current).toBe(70);
  });

  it("shows the full length when there is no deadline yet", async () => {
    const { result } = await countdown({ deadline: undefined });

    expect(result.current).toBe(1500);
  });
});
