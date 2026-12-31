import { beforeEach, describe, expect, it } from "vitest";
import { measureBars, rowProfile, SAMPLE_HEIGHT as H } from "../../src/engine/bars";
import { BarTracker } from "../../src/engine/tracker";

/** A frame with black bars and picture of the given brightness between them. */
const frame = (top: number, bottom = top, level = 180) =>
  new Uint8Array(H).map((_, y) => (y < top || y >= H - bottom ? 4 : level));
const FULL = frame(0);
const SCOPE = frame(46); // 2.39:1 inside 16:9
const BLACK_FRAME = new Uint8Array(H);

let t: BarTracker;
let now: number;
/** Feed n frames at 25 fps. */
const play = (rows: Uint8Array, n: number) => {
  for (let i = 0; i < n; i++) t.update(rows, (now += 40));
};
beforeEach(() => {
  t = new BarTracker();
  now = 0;
});

describe("frame measuring", () => {
  it("takes the brightest channel of each row", () => {
    const px = new Uint8ClampedArray([0, 0, 0, 255, 9, 200, 1, 255, 5, 5, 5, 255, 0, 0, 7, 255]);
    expect([...rowProfile(px, 2, 2)]).toEqual([200, 7]);
  });
  it("measures bars and recognises an all-black frame", () => {
    expect(measureBars(frame(46, 44))).toEqual({ top: 46, bottom: 44 });
    expect(measureBars(BLACK_FRAME)).toBeNull();
  });
});

describe("BarTracker", () => {
  it("leaves full-height video alone", () => {
    play(FULL, 100);
    expect(t.bar).toBe(0);
    expect(t.mixed).toBe(false);
  });

  it("confirms steady bars, but not at once", () => {
    play(SCOPE, 3);
    expect(t.bar).toBe(0);
    play(SCOPE, 12);
    expect(t.bar).toBeCloseTo(47 / H);
  });

  it("zooms out on the first full-height frame and back in quickly", () => {
    play(SCOPE, 20);
    play(FULL, 1);
    expect(t.bar).toBe(0);
    play(SCOPE, 2);
    expect(t.bar).toBeGreaterThan(0);
  });

  it("holds through black frames and dark scenes", () => {
    play(SCOPE, 20);
    const zoomed = t.bar;
    play(BLACK_FRAME, 50);
    play(frame(120, 90, 60), 50);
    expect(t.bar).toBe(zoomed);
  });

  it("ignores uneven, soft-edged, tiny and huge bars", () => {
    const soft = new Uint8Array(H).map((_, y) => Math.min(180, Math.min(y, H - 1 - y)));
    for (const rows of [frame(46, 60), soft, frame(4), frame(130)]) {
      play(rows, 50);
      expect(t.bar).toBe(0);
    }
  });

  it("ignores bars that keep moving", () => {
    for (let i = 0; i < 60; i++) play(frame(20 + (i % 10) * 4), 1);
    expect(t.bar).toBe(0);
  });

  it("learns a second bar size and switches between the two", () => {
    const FLAT = frame(20); // 2:1
    play(SCOPE, 20);
    play(FLAT, 20);
    expect(t.bar).toBeCloseTo(21 / H);
    play(SCOPE, 2);
    expect(t.bar).toBeCloseTo(47 / H);
    play(FLAT, 2);
    expect(t.bar).toBeCloseTo(21 / H);
  });

  it("reports a mixed video, whichever kind of shot comes first", () => {
    play(FULL, 10);
    play(SCOPE, 20);
    expect(t.mixed).toBe(true);
    t.reset();
    play(SCOPE, 20);
    expect(t.mixed).toBe(false);
    play(FULL, 10);
    expect(t.mixed).toBe(true);
  });

  it("forgets everything on reset", () => {
    play(SCOPE, 20);
    t.reset();
    expect(t.bar).toBe(0);
    play(SCOPE, 2);
    expect(t.bar).toBe(0);
  });
});
