import React from "react";
import { render, screen } from "@testing-library/react-native";
import fs from "fs";
import path from "path";
import { GLYPHS } from "../src/constants/glyphs";
import { SKILLS } from "../src/constants/skills";
import Glyph from "../src/components/Glyph";
import SkillIcon from "../src/components/SkillIcon";

jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const PATH_ONLY = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+$/;

describe("the Aurora glyph set", () => {
  it("has a glyph for every skill", () => {
    SKILLS.forEach(skillName => expect(GLYPHS[skillName]).toBeDefined());
  });

  it("has the seven glyphs the tour and What's New use", () => {
    ["task", "run", "done", "start", "reward", "ruler", "sky"].forEach(name => expect(GLYPHS[name]).toBeDefined());
  });

  it("gives every glyph at least one shape that is not a detail", () => {
    Object.entries(GLYPHS).forEach(([name, shapes]) => {
      expect(shapes.filter(shape => !shape.x).length).toBeGreaterThan(0);
      expect(name).toBeTruthy();
    });
  });

  it("writes every path with SVG path commands and numbers only", () => {
    Object.values(GLYPHS).flat().filter(shape => shape.p).forEach(shape => expect(shape.p).toMatch(PATH_ONLY));
  });

  it("keeps every circle inside the 24 unit grid", () => {
    Object.values(GLYPHS).flat().filter(shape => shape.c).forEach(({ c: [centreX, centreY, radius] }) => {
      expect(centreX - radius).toBeGreaterThanOrEqual(0);
      expect(centreX + radius).toBeLessThanOrEqual(24);
      expect(centreY - radius).toBeGreaterThanOrEqual(0);
      expect(centreY + radius).toBeLessThanOrEqual(24);
    });
  });
});

describe("Glyph", () => {
  const shapeCount = async (size) => {
    const { toJSON } = await render(<Glyph name="Resolve" size={size} color="#fff" />);
    return JSON.stringify(toJSON()).match(/"type":"RNSVG(Path|Circle)"/g)?.length ?? 0;
  };

  it("draws fewer shapes at 11 pt than at 36 pt, because the detail layer is dropped", async () => {
    const small = await shapeCount(11);
    const large = await shapeCount(36);

    expect(small).toBeLessThan(large);
  });

  it("draws nothing for a name that is not in the set", async () => {
    await render(<Glyph name="Nope" size={24} color="#fff" />);

    expect(screen.toJSON()).toBeNull();
  });

  it("never imports the icon font", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "src", "components", "Glyph.js"), "utf8");

    expect(source).not.toMatch(/vector-icons/);
  });
});

describe("SkillIcon", () => {
  it("draws the glyph for a skill, whatever the case of the name", async () => {
    await render(<SkillIcon skill="LOGIC FLOW" size={22} color="#818cf8" />);

    expect(screen.queryByText(/icon:/)).toBeNull();
  });

  it("falls back to a plain ring for a skill it has no glyph for, and for no skill at all", async () => {
    await render(<SkillIcon skill="Unknown" size={22} color="#fff" />);
    expect(screen.getByText("icon:ellipse-outline")).toBeTruthy();

    await render(<SkillIcon skill={null} size={22} color="#fff" />);
    expect(screen.getAllByText("icon:ellipse-outline").length).toBeGreaterThan(0);
  });
});
