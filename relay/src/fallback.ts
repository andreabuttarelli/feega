export const FALLBACK_CAP_BYTES = 10 * 1024 ** 3;
export const THROTTLE_BYTES_PER_S = 64 * 1024;

const SAVE_EVERY_BYTES = 256 * 1024;
const MS_PER_SECOND = 1000;
const MONTH_LENGTH = 7;

export type FallbackUsage = { month: string; bytes: number };

type Limits = { cap: number; throttleBytesPerS: number };

const monthOf = (nowMs: number) => new Date(nowMs).toISOString().slice(0, MONTH_LENGTH);

export class FallbackMeter {
  private usage: FallbackUsage = { month: '', bytes: 0 };
  private unsaved = 0;

  constructor(private limits: Limits) {}

  load(saved: FallbackUsage | undefined): void {
    this.usage = saved ?? { month: '', bytes: 0 };
  }

  withCap(cap: number): void {
    this.limits = { ...this.limits, cap };
  }

  add(bytes: number, nowMs: number): number {
    const month = monthOf(nowMs);
    this.usage = this.usage.month === month ? this.usage : { month, bytes: 0 };
    this.usage.bytes += bytes;
    this.unsaved += bytes;

    return this.usage.bytes > this.limits.cap ? Math.ceil((bytes / this.limits.throttleBytesPerS) * MS_PER_SECOND) : 0;
  }

  state(): FallbackUsage {
    return { ...this.usage };
  }

  dirty(): boolean {
    return this.unsaved >= SAVE_EVERY_BYTES;
  }

  saved(): void {
    this.unsaved = 0;
  }
}
