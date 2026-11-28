import fs from "fs";
import path from "path";
import { homeSurface } from "../src/utils/homeSurface";
import { popupCardColor } from "../src/utils/popupCardColor";
import { tintOnto } from "../src/utils/tintOnto";
import { HOME_SURFACE } from "../src/constants/layout";
import { SKILL_COLORS, AURORA_NIGHT } from "../src/constants/colors";

// A see-through card is only as readable as the brightest sky behind it. This lays the shared
// surface over every sky colour of every theme, under the same layers SolarBackdrop draws.
// The sun and moon discs are not included.

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", "src", ...parts), "utf8");
const backdrop = read("components", "SolarBackdrop.js");
const palettes = backdrop.slice(backdrop.indexOf("const SKY_DEFAULT"), backdrop.indexOf("const THEMED_SKIES"));
const skyColours = [
  ...AURORA_NIGHT,
  ...palettes.split(/\r?\n/)
    .filter(line => /^\s+(morning|day|noon|evening|sunset|night):/.test(line))
    .flatMap(line => line.match(/#[0-9a-fA-F]{6}/g) ?? []),
];
const accents = [...read("context", "ThemeContext.js").matchAll(/\{ accent: "(#[0-9a-f]{6})"/g)].map(match => match[1]);

const DARK_LAYER = { colour: "#04060c", strength: 0.28 };
const ACCENT_LAYER = 14 / 255;
const WHITE = "#ffffff";

function luminance(hex) {
  return [1, 3, 5]
    .map(start => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(first, second) {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

// The weakest contrast of a text colour over a card face, across every theme and sky.
function weakest(faceFor, textOn) {
  return Math.min(...accents.flatMap(accent => skyColours.map((sky) => {
    const behind = tintOnto(tintOnto(sky, DARK_LAYER.colour, DARK_LAYER.strength), accent, ACCENT_LAYER);
    const card = tintOnto(behind, faceFor(popupCardColor(accent)), HOME_SURFACE.strength);
    return contrast(textOn(card), card);
  })));
}

describe("homeSurface", () => {
  it("adds the shared strength to a card colour", () => {
    expect(homeSurface("#18232e")).toBe("#18232ea3");
  });

  it("finds the skies and themes it is meant to check", () => {
    expect(accents).toHaveLength(12);
    expect(skyColours.length).toBeGreaterThan(60);
  });

  it("keeps white text readable on every skill's trained card", () => {
    for (const colour of Object.values(SKILL_COLORS)) {
      expect(weakest(base => tintOnto(base, colour, HOME_SURFACE.skillTint), () => WHITE)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps soft white text readable on a plain card", () => {
    expect(weakest(base => base, card => tintOnto(card, WHITE, 0.8))).toBeGreaterThanOrEqual(4.5);
  });
});
