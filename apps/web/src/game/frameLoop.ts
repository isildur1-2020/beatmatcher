type FrameCallback = (dtSeconds: number, now: number) => void;

/**
 * One requestAnimationFrame loop for the whole app: physics first, then every visual
 * subscriber (platters, BPM readouts, meters) reads the fresh values.
 */
export class FrameLoop {
  readonly #callbacks = new Set<FrameCallback>();
  readonly #tick: (dt: number) => void;
  #handle: number | null = null;
  #last = 0;

  constructor(tick: (dt: number) => void) {
    this.#tick = tick;
  }

  subscribe(callback: FrameCallback): () => void {
    this.#callbacks.add(callback);
    return () => this.#callbacks.delete(callback);
  }

  start(): void {
    if (this.#handle !== null) return;
    this.#last = performance.now();
    const frame = (now: number) => {
      const dt = Math.max(0, (now - this.#last) / 1000);
      this.#last = now;
      this.step(dt, now);
      this.#handle = requestAnimationFrame(frame);
    };
    this.#handle = requestAnimationFrame(frame);
  }

  stop(): void {
    if (this.#handle !== null) cancelAnimationFrame(this.#handle);
    this.#handle = null;
  }

  /** Run one frame manually (used by tests). */
  step(dtSeconds: number, now = performance.now()): void {
    this.#tick(dtSeconds);
    for (const callback of this.#callbacks) callback(dtSeconds, now);
  }
}
