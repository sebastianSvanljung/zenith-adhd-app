import { launchTone, LAUNCH_TONE_CEILING, LAUNCH_RAMP_MS } from "../src/utils/launchTone";
import { COLORS, LAUNCH_T_GRAY, AURORA_NIGHT } from "../src/constants/colors";

function channelsOf(hex) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
}

function luminanceOf(channels) {
  const [red, green, blue] = channels.map(channel => {
    const share = channel / 255;
    return share <= 0.03928 ? share / 12.92 : Math.pow((share + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(channelsA, channelsB) {
  const [lighter, darker] = [luminanceOf(channelsA), luminanceOf(channelsB)].sort((first, second) => second - first);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("launchTone", () => {
  it("starts empty and reaches the ceiling when the ramp ends, never full", () => {
    expect(launchTone(0)).toBe(0);
    expect(launchTone(LAUNCH_RAMP_MS)).toBeCloseTo(LAUNCH_TONE_CEILING, 5);
    expect(launchTone(60000)).toBeCloseTo(LAUNCH_TONE_CEILING, 5);
    expect(LAUNCH_TONE_CEILING).toBeLessThan(1);
  });

  it("only ever brightens, quickly at first", () => {
    let previous = 0;
    for (let ms = 0; ms <= LAUNCH_RAMP_MS; ms += 100) {
      const tone = launchTone(ms);
      expect(tone).toBeGreaterThanOrEqual(previous);
      previous = tone;
    }
    expect(launchTone(300)).toBeGreaterThan(0.2);
    expect(launchTone(1000)).toBeGreaterThan(0.5);
  });

  it("ignores a negative time", () => {
    expect(launchTone(-500)).toBe(0);
  });
});

describe("the launch T's colours", () => {
  it("makes the finished white clearly different from the waiting gray (at least 3 to 1)", () => {
    expect(contrast([255, 255, 255], channelsOf(LAUNCH_T_GRAY))).toBeGreaterThanOrEqual(3);
  });

  it("holds partway up the bar of the T, so gray still shows at the top and it never looks finished", () => {
    const BAR_STARTS_AT = (500 - 170) / 500;

    expect(LAUNCH_TONE_CEILING).toBeGreaterThan(BAR_STARTS_AT);
    expect(LAUNCH_TONE_CEILING).toBeLessThanOrEqual(0.85);
  });

  it("keeps the gray T visible against the top of the night sky (at least 3 to 1)", () => {
    expect(contrast(channelsOf(LAUNCH_T_GRAY), channelsOf(AURORA_NIGHT[1]))).toBeGreaterThanOrEqual(3);
  });

  it("is the same sky the default theme uses at night", () => {
    expect(COLORS.surface).toBeDefined();
    expect(AURORA_NIGHT).toEqual(["#130a30", "#35176c"]);
  });
});
