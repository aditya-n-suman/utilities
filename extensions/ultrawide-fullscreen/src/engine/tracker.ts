// Decides, frame by frame, which baked-in bars to zoom past. Handles videos that switch aspect ratio mid-way.
//
// - Zooming in on a new bar size needs matching, sharp-edged bars that hold still for CONFIRM_MS.
// - A bar size already seen in this video is recognised after REPEAT_FRAMES.
// - Zooming out is immediate as soon as picture shows up where the bars were.
// - Black or murky frames prove nothing, so they change nothing.

import { hasEdge, measureBars, pictureInBars, type RowProfile } from "./bars";

const CONFIRM_MS = 400;
const CONFIRM_FRAMES = 5;
const REPEAT_FRAMES = 2;
/** Full-height frames needed before the video counts as having full-height shots ("keep size steady"). */
const FULL_FRAMES = 5;
/** Rows by which top and bottom bars, or two sightings of the same bar, may differ. */
const TOLERANCE = 3;
/** Bars outside this range (fraction of the frame, each side) are ignored: too thin to matter, or a title card. */
const MIN_BAR = 0.02;
const MAX_BAR = 0.2;

interface Candidate {
  size: number;
  since: number;
  frames: number;
}

export class BarTracker {
  /** Bar sizes (rows) confirmed in this video. */
  private known: number[] = [];
  private current = 0;
  private height = 1;
  private candidate: Candidate | null = null;
  private repeat: { size: number; frames: number } | null = null;
  private fullFrames = 0;

  /** Current bar as a fraction of the frame height; 0 = show the whole frame. */
  get bar(): number {
    // One extra row, so the blurred edge of the bar is hidden as well.
    return this.current ? (this.current + 1) / this.height : 0;
  }

  /** This video has shown both full-height and letterboxed shots. */
  get mixed(): boolean {
    return this.known.length > 0 && this.fullFrames >= FULL_FRAMES;
  }

  /** Call when a different video (or an ad) starts. */
  reset(): void {
    this.known = [];
    this.current = 0;
    this.candidate = null;
    this.repeat = null;
    this.fullFrames = 0;
  }

  /** Feed one frame; `now` in milliseconds. */
  update(rows: RowProfile, now: number): void {
    this.height = rows.length;
    const bars = measureBars(rows);
    if (!bars) return; // all black

    if (this.current && pictureInBars(rows, this.current)) this.current = 0;
    if (pictureInBars(rows, Math.ceil(MIN_BAR * rows.length) + 3)) {
      this.fullFrames++;
      this.candidate = this.repeat = null;
      return;
    }

    const seen = this.matchKnown(rows);
    if (seen) {
      this.candidate = null;
      if (seen === this.current) {
        this.repeat = null;
        return;
      }
      this.repeat = this.repeat?.size === seen ? { size: seen, frames: this.repeat.frames + 1 } : { size: seen, frames: 1 };
      if (this.repeat.frames >= REPEAT_FRAMES) {
        this.current = seen;
        this.repeat = null;
      }
      return;
    }
    this.repeat = null;
    this.confirmNew(rows, bars.top, bars.bottom, now);
  }

  /** The known bar size this frame shows, if any. One sharp edge is enough: the other may be dark picture. */
  private matchKnown(rows: RowProfile): number | undefined {
    return this.known.find(
      (size) => !pictureInBars(rows, size) && (hasEdge(rows, size, "top") || hasEdge(rows, size, "bottom")),
    );
  }

  private confirmNew(rows: RowProfile, top: number, bottom: number, now: number): void {
    const size = Math.min(top, bottom);
    const plausible =
      Math.abs(top - bottom) <= TOLERANCE &&
      size >= MIN_BAR * rows.length &&
      size <= MAX_BAR * rows.length &&
      hasEdge(rows, top, "top") &&
      hasEdge(rows, bottom, "bottom");
    // An unclear frame neither confirms nor rules out; one with a different size restarts the wait.
    if (!plausible) return;

    if (!this.candidate || Math.abs(this.candidate.size - size) > 1 || now < this.candidate.since) {
      this.candidate = { size, since: now, frames: 1 };
      return;
    }
    this.candidate.frames++;
    this.candidate.size = Math.min(this.candidate.size, size);
    if (this.candidate.frames >= CONFIRM_FRAMES && now - this.candidate.since >= CONFIRM_MS) {
      this.current = this.candidate.size;
      this.known.push(this.current);
      this.candidate = null;
    }
  }
}
