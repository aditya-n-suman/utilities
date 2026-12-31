// Where to put the <video> inside the fullscreen player. Pure maths, no DOM.

export type Mode = "smart" | "fill" | "stretch";
export type Position = "top" | "center" | "bottom";

export interface Size {
  width: number;
  height: number;
}

export interface Layout extends Size {
  left: number;
  top: number;
  objectFit: "cover" | "fill";
}

export interface LayoutInput {
  player: Size;
  /** Decoded size of the video (videoWidth × videoHeight). */
  source: Size;
  mode: Mode;
  position: Position;
  /** Smart: height of the baked-in bar at the top (= bottom), as a fraction of the frame. 0 = none. */
  bar: number;
}

/** Wider than any 16:9 or 16:10 screen; 21:9 is about 2.33–2.4. */
const MIN_PLAYER_ASPECT = 1.9;
/** Smart crops up to this much more than the bars, so 2.35:1 films don't leave slivers on a 2.39:1 screen. */
const SLIVER = 0.04;
/** Fill leaves portrait and square videos alone: filling would keep only a thin slice. */
const MIN_FILL_ASPECT = 1.2;

export function isUltrawide({ width, height }: Size): boolean {
  return height > 0 && width / height >= MIN_PLAYER_ASPECT;
}

/** Returns null when YouTube's own layout should be left alone. */
export function computeLayout({ player, source, mode, position, bar }: LayoutInput): Layout | null {
  if (!isUltrawide(player) || !(source.width > 0) || !(source.height > 0)) return null;
  const aspect = source.width / source.height;

  if (mode === "stretch") {
    return { left: 0, top: 0, width: player.width, height: player.height, objectFit: "fill" };
  }

  if (mode === "fill") {
    if (aspect < MIN_FILL_ASPECT) return null;
    const scale = Math.max(player.width / aspect, player.height);
    return place(player, scale * aspect, scale, position);
  }

  if (bar <= 0) return null;
  // Heights of the whole frame at which the picture between the bars fits the player's width and height.
  const byWidth = player.width / aspect;
  const byHeight = player.height / (1 - 2 * bar);
  const fit = Math.min(byWidth, byHeight);
  const cover = Math.max(byWidth, byHeight);
  const height = cover / fit <= 1 + SLIVER ? cover : fit;
  // Never smaller than YouTube's own size.
  if (height <= Math.min(byWidth, player.height) + 1) return null;
  return place(player, height * aspect, height, "center");
}

function place(player: Size, width: number, height: number, position: Position): Layout {
  const overflow = height - player.height;
  const top = position === "top" ? 0 : position === "bottom" ? -overflow : -overflow / 2;
  return { left: (player.width - width) / 2, top, width, height, objectFit: "cover" };
}

export interface Box extends Size {
  left: number;
  top: number;
}

/** CSS transform (about the centre) that makes an element at `to` look as if it were still at `from`. */
export function transformBetween(from: Box, to: Box): string {
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}
