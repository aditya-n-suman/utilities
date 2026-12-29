import { describe, expect, it } from "vitest";
import { computeLayout, isUltrawide, transformBetween, type LayoutInput } from "../../src/engine/layout";

const base: LayoutInput = {
  player: { width: 3440, height: 1440 },
  source: { width: 1920, height: 1080 },
  mode: "smart",
  position: "center",
  bar: 0,
};
const scopeBar = (1 - 16 / 9 / 2.39) / 2;

describe("isUltrawide", () => {
  it("accepts 21:9 and 32:9, rejects 16:9, 16:10 and empty", () => {
    expect(isUltrawide({ width: 2560, height: 1080 })).toBe(true);
    expect(isUltrawide({ width: 5120, height: 1440 })).toBe(true);
    expect(isUltrawide({ width: 1920, height: 1080 })).toBe(false);
    expect(isUltrawide({ width: 1920, height: 1200 })).toBe(false);
    expect(isUltrawide({ width: 0, height: 0 })).toBe(false);
  });
});

describe("computeLayout", () => {
  it("does nothing on a 16:9 screen in any mode", () => {
    for (const mode of ["smart", "fill", "stretch"] as const) {
      expect(computeLayout({ ...base, mode, bar: scopeBar, player: { width: 2560, height: 1440 } })).toBeNull();
    }
  });

  it("does nothing before the video size is known", () => {
    expect(computeLayout({ ...base, mode: "fill", source: { width: 0, height: 0 } })).toBeNull();
  });

  it("smart leaves full-height video alone", () => {
    expect(computeLayout(base)).toBeNull();
  });

  it("smart fills the screen when the picture is about as wide as it", () => {
    for (const aspect of [2.35, 2.39, 2.4]) {
      const l = computeLayout({ ...base, bar: (1 - 16 / 9 / aspect) / 2 })!;
      expect(l.width).toBeGreaterThanOrEqual(3440 - 0.01);
      expect(l.height * (16 / 9 / aspect)).toBeGreaterThanOrEqual(1440 - 0.01);
      expect(l.left + l.width / 2).toBeCloseTo(1720);
      expect(l.top + l.height / 2).toBeCloseTo(720);
      expect(l.width / l.height).toBeCloseTo(16 / 9);
    }
  });

  it("smart never crops picture that is much narrower than the screen", () => {
    const l = computeLayout({ ...base, bar: (1 - 16 / 9 / 2) / 2 })!; // 2:1 picture
    expect(l.height * (16 / 9 / 2)).toBeCloseTo(1440);
    expect(l.width).toBeCloseTo(2880);
  });

  it("smart removes the bars on 32:9 without cropping the picture", () => {
    const l = computeLayout({ ...base, player: { width: 5120, height: 1440 }, bar: scopeBar })!;
    expect(l.height * (1 - 2 * scopeBar)).toBeCloseTo(1440);
    expect(l.width).toBeLessThan(5120);
  });

  it("fill covers the screen and honours the position", () => {
    const at = (position: LayoutInput["position"]) => computeLayout({ ...base, mode: "fill", position })!;
    expect(at("center")).toMatchObject({ left: 0, width: 3440, height: 1935, top: -247.5, objectFit: "cover" });
    expect(at("top").top).toBeCloseTo(0);
    expect(at("bottom").top).toBeCloseTo(-495);
  });

  it("fill leaves portrait video alone", () => {
    expect(computeLayout({ ...base, mode: "fill", source: { width: 1080, height: 1920 } })).toBeNull();
  });

  it("stretch uses the whole player", () => {
    expect(computeLayout({ ...base, mode: "stretch" })).toEqual({ left: 0, top: 0, width: 3440, height: 1440, objectFit: "fill" });
  });
});

describe("transformBetween", () => {
  it("maps the new box back onto the old one", () => {
    const from = { left: 440, top: 0, width: 2560, height: 1440 };
    expect(transformBetween(from, { left: 0, top: 0, width: 3440, height: 1440 })).toBe(`translate(0px, 0px) scale(${2560 / 3440}, 1)`);
    expect(transformBetween(from, { left: 0, top: 0, width: 2560, height: 720 })).toBe("translate(440px, 360px) scale(1, 2)");
  });
});
