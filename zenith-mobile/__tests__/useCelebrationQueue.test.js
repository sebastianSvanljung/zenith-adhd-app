import { renderHook, act } from "@testing-library/react-native";
import { useCelebrationQueue } from "../src/hooks/useCelebrationQueue";

const RANK_UP  = { type: "totalLevelUp", level: 3 };
const SKILL_99 = { type: "skill99", level: 99 };
const DAY_7    = { type: "milestone", days: 7 };
const DAY_30   = { type: "milestone", days: 30 };

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function setup() {
  return renderHook(() => useCelebrationQueue());
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

describe("useCelebrationQueue", () => {
  it("shows nothing until something is added", async () => {
    const { result } = await setup();

    expect(result.current.current).toBeNull();
  });

  it("opens the first celebration straight away", async () => {
    const { result } = await setup();

    await act(async () => { result.current.show([RANK_UP]); });

    expect(result.current.current).toBe(RANK_UP);
  });

  it("ignores empty slots such as a milestone that did not happen", async () => {
    const { result } = await setup();

    await act(async () => { result.current.show([null, RANK_UP, null]); });
    await act(async () => { result.current.dismiss(); });
    await pass(600);

    expect(result.current.current).toBeNull();
  });

  it("shows the milestone after a rank-up is dismissed, which used to lose it", async () => {
    const { result } = await setup();
    await act(async () => { result.current.show([RANK_UP, DAY_7]); });

    await act(async () => { result.current.dismiss(); });
    expect(result.current.current).toBeNull();

    await pass(600);
    expect(result.current.current).toBe(DAY_7);
  });

  it("keeps the order it was given, for any number of celebrations", async () => {
    const { result } = await setup();
    await act(async () => { result.current.show([SKILL_99, DAY_30]); });
    expect(result.current.current).toBe(SKILL_99);

    await act(async () => { result.current.dismiss(); });
    await pass(600);
    expect(result.current.current).toBe(DAY_30);

    await act(async () => { result.current.dismiss(); });
    await pass(600);
    expect(result.current.current).toBeNull();
  });

  it("waits a moment between two celebrations so iOS can finish closing the first", async () => {
    const { result } = await setup();
    await act(async () => { result.current.show([RANK_UP, DAY_7]); });
    await act(async () => { result.current.dismiss(); });

    await pass(400);

    expect(result.current.current).toBeNull();
  });

  it("ignores a second dismissal while the pause is running", async () => {
    const { result } = await setup();
    await act(async () => { result.current.show([RANK_UP, DAY_7, DAY_30]); });

    await act(async () => { result.current.dismiss(); });
    await act(async () => { result.current.dismiss(); });
    await pass(600);

    expect(result.current.current).toBe(DAY_7);
  });

  it("adds celebrations that arrive while one is open to the back of the line", async () => {
    const { result } = await setup();
    await act(async () => { result.current.show([RANK_UP]); });
    await act(async () => { result.current.show([DAY_7]); });
    expect(result.current.current).toBe(RANK_UP);

    await act(async () => { result.current.dismiss(); });
    await pass(600);

    expect(result.current.current).toBe(DAY_7);
  });

  it("runs an after-callback at once when nothing is open", async () => {
    const { result } = await setup();
    const callback = jest.fn();

    await act(async () => { result.current.afterCelebrations(callback); });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("holds an after-callback until every celebration has been shown", async () => {
    const { result } = await setup();
    const callback = jest.fn();
    await act(async () => { result.current.show([RANK_UP, DAY_7]); });
    await act(async () => { result.current.afterCelebrations(callback); });

    await act(async () => { result.current.dismiss(); });
    await pass(600);
    expect(callback).not.toHaveBeenCalled();

    await act(async () => { result.current.dismiss(); });
    await pass(600);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("runs each after-callback only once", async () => {
    const { result } = await setup();
    const callback = jest.fn();
    await act(async () => { result.current.show([RANK_UP]); });
    await act(async () => { result.current.afterCelebrations(callback); });

    await act(async () => { result.current.dismiss(); });
    await pass(600);
    await act(async () => { result.current.show([DAY_7]); });
    await act(async () => { result.current.dismiss(); });
    await pass(600);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("does nothing when dismissed with nothing open", async () => {
    const { result } = await setup();

    await act(async () => { result.current.dismiss(); });
    await pass(600);

    expect(result.current.current).toBeNull();
  });
});
