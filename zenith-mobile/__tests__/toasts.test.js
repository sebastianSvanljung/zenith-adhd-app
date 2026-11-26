import { makeToast, withToast, streakLostToast, MAX_TOASTS, TOAST_DURATION_MS } from "../src/utils/toasts";

describe("makeToast", () => {
  it("gives two notifications made in the same moment different ids", () => {
    jest.spyOn(Date, "now").mockReturnValue(1000);

    const first = makeToast({ type: "info", message: "One" });
    const second = makeToast({ type: "info", message: "Two" });

    expect(first.id).not.toBe(second.id);
    jest.restoreAllMocks();
  });

  it("keeps an error longer than a success, and a lost streak longest", () => {
    expect(makeToast({ type: "error", message: "x" }).duration).toBeGreaterThan(makeToast({ type: "success", message: "x" }).duration);
    expect(makeToast({ type: "streak_lost", message: "x" }).duration).toBe(Math.max(...Object.values(TOAST_DURATION_MS)));
  });

  it("treats an unknown kind like information", () => {
    expect(makeToast({ type: "mystery", message: "x" }).duration).toBe(TOAST_DURATION_MS.info);
  });
});

describe("withToast", () => {
  it("keeps at most three, dropping the oldest", () => {
    const list = [1, 2, 3, 4, 5].reduce((toasts, number) => withToast(toasts, number), []);

    expect(list).toHaveLength(MAX_TOASTS);
    expect(list).toEqual([3, 4, 5]);
  });
});

describe("streakLostToast", () => {
  it("says one day in the singular", () => {
    expect(streakLostToast(1).detail).toBe("1 day was solid. Come back whenever you're ready");
  });

  it("says days for more than one", () => {
    expect(streakLostToast(12).detail).toBe("12 days was solid. Come back whenever you're ready");
  });
});
