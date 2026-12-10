import { COLORS, SKILL_COLORS } from "../src/constants/colors";
import {
  FINAL_SECONDS_RED, PAUSED_TIMER, RING_AURORA, RING_AURORA_SCRIM, RING_DISC,
  SESSION_DIM, SESSION_PANEL, SESSION_TEXT, SESSION_TEXT_SOFT,
} from "../src/constants/sessionLook";

// Reads "#rrggbb" or "rgba(r,g,b,a)" as [red, green, blue, alpha].
function parse(color) {
  if (color.startsWith("#")) return [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16)).concat(1);
  return color.match(/[\d.]+/g).map(Number);
}

const over = (under, color) => {
  const [red, green, blue, alpha] = parse(color);
  return [red, green, blue].map((channel, index) => under[index] * (1 - alpha) + channel * alpha);
};

const luminance = rgb => rgb
  .map(channel => channel / 255)
  .map(channel => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);

function ratio(color, background) {
  const [lighter, darker] = [luminance(over(background, color)), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

// Pure white is the brightest thing any sky, sun or moon can put behind the text.
const BRIGHTEST_SKY = over([255, 255, 255], "rgba(4,6,12,0.28)");
const dimmed = over(BRIGHTEST_SKY, SESSION_DIM);

describe("session screen readability on the brightest possible sky", () => {
  it("keeps white text readable on the dimmed sky and on panels", () => {
    expect(ratio(SESSION_TEXT, dimmed)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(SESSION_TEXT_SOFT, dimmed)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(SESSION_TEXT_SOFT, over(dimmed, SESSION_PANEL))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the coloured text readable on panels", () => {
    const panel = over(dimmed, SESSION_PANEL);

    for (const color of [COLORS.deepFocusLink, COLORS.dangerText, COLORS.gold]) {
      expect(ratio(color, panel)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the skill badge readable for every skill", () => {
    for (const color of Object.values(SKILL_COLORS)) {
      expect(ratio(COLORS.onAccent, parse(color).slice(0, 3))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the large timer readable inside the ring", () => {
    const discs = [over(dimmed, RING_DISC), ...RING_AURORA.map(color => over(parse(color).slice(0, 3), RING_AURORA_SCRIM))];

    for (const disc of discs) {
      expect(ratio(PAUSED_TIMER, disc)).toBeGreaterThanOrEqual(3);
      expect(ratio(FINAL_SECONDS_RED, disc)).toBeGreaterThanOrEqual(3);
    }
  });
});
