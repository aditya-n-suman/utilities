// Finds black bars baked into the top and bottom of one downscaled RGBA frame. Pure, no DOM.

/** Sampling size. Tall and narrow: bar height needs precision, width doesn't. */
export const SAMPLE_WIDTH = 80;
export const SAMPLE_HEIGHT = 360;

/** Brightest channel in a row, per row (0–255). */
export type RowProfile = Uint8Array;

/** A row at or below this is black (compressed video black is rarely exactly 0). */
export const BLACK = 22;
/** A row at or above this is definitely picture. */
export const PICTURE = 40;

export function rowProfile(rgba: Uint8ClampedArray, width: number, height: number): RowProfile {
  const rows = new Uint8Array(height);
  for (let y = 0, i = 0; y < height; y++) {
    let max = 0;
    for (let x = 0; x < width; x++, i += 4) {
      max = Math.max(max, rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    }
    rows[y] = max;
  }
  return rows;
}

export interface Bars {
  top: number;
  bottom: number;
}

/** Rows of black at the top and bottom, or null if the whole frame is black. */
export function measureBars(rows: RowProfile): Bars | null {
  let top = 0;
  while (top < rows.length && rows[top]! <= BLACK) top++;
  if (top === rows.length) return null;
  let bottom = 0;
  while (rows[rows.length - 1 - bottom]! <= BLACK) bottom++;
  return { top, bottom };
}

/** True when picture starts abruptly at `size` rows in from the given edge, as it does at a real bar. */
export function hasEdge(rows: RowProfile, size: number, side: "top" | "bottom"): boolean {
  const at = (n: number) => rows[side === "top" ? n : rows.length - 1 - n] ?? 0;
  if (at(size - 3) > BLACK) return false;
  return Math.max(at(size), at(size + 1), at(size + 2), at(size + 3)) >= PICTURE;
}

/** True when there is clearly picture where bars of `size` rows would be. */
export function pictureInBars(rows: RowProfile, size: number): boolean {
  // Skip the rows next to the edge: scaling blurs the picture into them.
  const depth = Math.max(1, size - 3);
  for (let n = 0; n < depth; n++) {
    if (rows[n]! >= PICTURE || rows[rows.length - 1 - n]! >= PICTURE) return true;
  }
  return false;
}
