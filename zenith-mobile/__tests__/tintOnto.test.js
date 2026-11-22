import { tintOnto } from "../src/utils/tintOnto";

describe("tintOnto", () => {
  it("returns the base colour when nothing is mixed in", () => {
    expect(tintOnto("#0f1420", "#22d3ee", 0)).toBe("#0f1420");
  });

  it("returns the tint when all of it is mixed in", () => {
    expect(tintOnto("#0f1420", "#22d3ee", 1)).toBe("#22d3ee");
  });

  it("mixes 12 percent of the accent into the card surface", () => {
    expect(tintOnto("#0f1420", "#22d3ee", 0.12)).toBe("#112b39");
  });

  it("mixes 12 percent of the streak orange into the card surface", () => {
    expect(tintOnto("#0f1420", "#fb923c", 0.12)).toBe("#2b2323");
  });

  it("always returns a solid six-digit hex colour", () => {
    expect(tintOnto("#000000", "#ffffff", 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("pads channels that come out below 16", () => {
    expect(tintOnto("#000000", "#0a0a0a", 1)).toBe("#0a0a0a");
  });
});
