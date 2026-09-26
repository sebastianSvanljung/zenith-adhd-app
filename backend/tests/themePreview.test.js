const { mixHex, skyGradientFor } = require("../../zenith-mobile/src/utils/themePreview.js");

describe("mixHex", () => {
  it("is the first color at 0 and the second at 1", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
  });

  it("lands part of the way in between", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#000000", "#ff0000", 0.5)).toBe("#800000");
  });

  it("pads single-digit channels so the result is always a full hex color", () => {
    expect(mixHex("#000000", "#0a0a0a", 1)).toBe("#0a0a0a");
    expect(mixHex("#000000", "#050505", 1)).toBe("#050505");
  });

  it("accepts short hex colors", () => {
    expect(mixHex("#000", "#fff", 1)).toBe("#ffffff");
  });
});

describe("skyGradientFor", () => {
  const theme = { accent: "#f72585", skyCore: "#050108" };

  it("starts a little way toward the accent from the theme's dark sky color", () => {
    const [top] = skyGradientFor(theme);

    expect(top).not.toBe("#050108");
    expect(top).toBe(mixHex("#050108", "#f72585", 0.3));
  });

  it("ends close to the accent without reaching it", () => {
    const [, bottom] = skyGradientFor(theme);

    expect(bottom).not.toBe("#f72585");
    expect(bottom).toBe(mixHex("#050108", "#f72585", 0.85));
  });

  it("can be made warmer or cooler", () => {
    expect(skyGradientFor(theme, 0, 1)).toEqual(["#050108", "#f72585"]);
  });
});
