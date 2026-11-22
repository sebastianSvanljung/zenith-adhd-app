import { sparkAngles, sparkPattern } from "../src/utils/sparkAngles";

describe("sparkAngles", () => {
  it("spreads a radial burst evenly round the circle", () => {
    expect(sparkAngles("radial", 4)).toEqual([0, 90, 180, 270]);
  });

  it("turns a second wave by the offset", () => {
    expect(sparkAngles("radial", 4, 22.5)).toEqual([22.5, 112.5, 202.5, 292.5]);
  });

  it("fans a burst across the top half", () => {
    const angles = sparkAngles("fan", 5);

    expect(angles[0]).toBe(-90);
    expect(angles[4]).toBe(90);
    expect(angles).toHaveLength(5);
  });

  it("points a drift toward the right", () => {
    const angles = sparkAngles("drift", 3);

    expect(Math.min(...angles)).toBe(60);
    expect(Math.max(...angles)).toBe(120);
  });

  it("sends a rise upward, narrower than a fan", () => {
    const angles = sparkAngles("rise", 6);

    expect(angles[0]).toBe(-70);
    expect(angles[5]).toBe(70);
  });

  it("puts a single spark in the middle of its arc", () => {
    expect(sparkAngles("fan", 1)).toEqual([0]);
  });

  it("falls back to a radial burst for an unknown pattern", () => {
    expect(sparkPattern("nope").arcDegrees).toBe(360);
  });

  it("pulls falling sparks down and rising sparks up", () => {
    expect(sparkPattern("fall").gravity).toBeGreaterThan(0);
    expect(sparkPattern("rise").gravity).toBeLessThan(0);
  });
});
