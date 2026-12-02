// Spaces model requests so a free-tier per-minute limit is not hit: requests queue instead of coming back 429.
// WT_GEMINI_RPM sets requests per minute (default 10, below the usual free-tier limit). 0 disables the limiter.
export class RateLimiter {
  private stamps: number[] = [];
  private tail: Promise<void> = Promise.resolve();

  private readonly perMinute: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    perMinute: number,
    now: () => number = Date.now,
    sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
  ) {
    this.perMinute = perMinute;
    this.now = now;
    this.sleep = sleep;
  }

  /** Resolves when a request may be sent. `onWait` is called once with the wait in ms when the caller has to queue. */
  acquire(onWait?: (ms: number) => void): Promise<void> {
    if (this.perMinute <= 0) return Promise.resolve();
    const run = this.tail.then(async () => {
      const windowMs = 60_000;
      this.stamps = this.stamps.filter((t) => this.now() - t < windowMs);
      if (this.stamps.length >= this.perMinute) {
        const wait = windowMs - (this.now() - this.stamps[0]) + 50;
        onWait?.(wait);
        await this.sleep(wait);
        this.stamps = this.stamps.filter((t) => this.now() - t < windowMs);
      }
      this.stamps.push(this.now());
    });
    this.tail = run.catch(() => {});
    return run;
  }
}

export const geminiLimiter = new RateLimiter(Number(process.env.WT_GEMINI_RPM ?? 10));
