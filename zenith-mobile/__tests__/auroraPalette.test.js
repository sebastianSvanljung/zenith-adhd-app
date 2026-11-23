import React from "react";
import { render, screen } from "@testing-library/react-native";
import fs from "fs";
import path from "path";
import AuroraBands, { AURORA_BANDS } from "../src/components/AuroraBands";
import { THEME_DATA } from "../src/context/ThemeContext";
import { COLORS } from "../src/constants/colors";

jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock("@clerk/clerk-expo", () => ({ useAuth: () => ({ userId: null }) }));

const SOURCE_ROOT = path.join(__dirname, "..", "src");

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(js|ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe("the Aurora default theme", () => {
  it("is the icon's teal on the icon's sky, and the static fallback agrees", () => {
    expect(THEME_DATA.default).toEqual({ accent: "#7fd2cf", skyCore: "#130a30" });
    expect(COLORS.accent).toBe(THEME_DATA.default.accent);
  });
});

describe("the old electric cyan", () => {
  // A skill colour and the Peak window colour are cyan on purpose. Anything else is the
  // old default accent left behind, which would make the app look like two palettes.
  const ALLOWED = { "constants/colors.js": 1, "constants/neural.js": 1 };

  it("appears only where it is a deliberate colour of its own", () => {
    const found = {};
    sourceFiles(SOURCE_ROOT).forEach(file => {
      const text = fs.readFileSync(file, "utf8");
      const hits = (text.match(/#22d3ee|34, ?211, ?238/gi) ?? []).length;
      if (hits > 0) found[path.relative(SOURCE_ROOT, file).split(path.sep).join("/")] = hits;
    });

    expect(found).toEqual(ALLOWED);
  });
});

describe("AuroraBands", () => {
  it("draws the four bands of the icon's sky", async () => {
    await render(<AuroraBands visibility={1} />);

    expect(screen.getByTestId("aurora-bands")).toBeTruthy();
    expect(AURORA_BANDS.map(band => band.id)).toEqual(["purple", "green", "blue", "periwinkle"]);
  });

  it("fades with the moon", async () => {
    await render(<AuroraBands visibility={0.4} />);

    expect(screen.getByTestId("aurora-bands").props.style).toEqual(expect.arrayContaining([expect.objectContaining({ opacity: 0.4 })]));
  });

  it("draws nothing once the moon is gone", async () => {
    await render(<AuroraBands visibility={0} />);

    expect(screen.queryByTestId("aurora-bands")).toBeNull();
  });

  it("never lets a band cover more than 55 percent, so text keeps its contrast", () => {
    AURORA_BANDS.forEach(band => expect(band.peak).toBeLessThanOrEqual(0.55));
  });
});
