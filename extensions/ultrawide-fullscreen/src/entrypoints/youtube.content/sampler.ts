import { rowProfile, SAMPLE_HEIGHT, SAMPLE_WIDTH, type RowProfile } from "../../engine/bars";

/** Sampling may use at most this share of the time. Slow machines check fewer frames. */
const MAX_LOAD = 0.15;

/** Calls back with a brightness profile of the frames a video shows, until stopped. */
export class FrameSampler {
  private canvas = document.createElement("canvas");
  private context: CanvasRenderingContext2D | null;
  private video: HTMLVideoElement | null = null;
  private handle = 0;
  private nextAt = 0;
  private cost = 0;

  constructor(private onFrame: (rows: RowProfile, now: number) => void) {
    this.canvas.width = SAMPLE_WIDTH;
    this.canvas.height = SAMPLE_HEIGHT;
    this.context = this.canvas.getContext("2d", { willReadFrequently: true, alpha: false });
  }

  start(video: HTMLVideoElement): void {
    if (this.video === video) return;
    this.stop();
    if (!this.context || !("requestVideoFrameCallback" in video)) return;
    this.video = video;
    // A paused video presents no new frame, so look at the one on screen now.
    if (video.readyState >= 2) this.sample(performance.now());
    this.schedule();
  }

  stop(): void {
    this.video?.cancelVideoFrameCallback(this.handle);
    this.video = null;
    this.nextAt = 0;
  }

  private schedule(): void {
    if (!this.video) return;
    this.handle = this.video.requestVideoFrameCallback((now) => {
      if (now >= this.nextAt) this.sample(now);
      this.schedule();
    });
  }

  private sample(now: number): void {
    const began = performance.now();
    let rows: RowProfile;
    try {
      this.context!.drawImage(this.video!, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      rows = rowProfile(this.context!.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    } catch {
      this.stop(); // protected video: frames can't be read, so Smart leaves it alone
      return;
    }
    const took = performance.now() - began;
    this.cost = this.cost ? this.cost * 0.9 + took * 0.1 : took;
    this.nextAt = now + this.cost / MAX_LOAD - 8;
    this.onFrame(rows, now);
  }
}
