import { describe, expect, it } from 'vitest';
import { FALLBACK_CAP_BYTES, FallbackMeter, THROTTLE_BYTES_PER_S } from '../src/fallback';

const GB = 1024 ** 3;
const DEC_20 = Date.UTC(2026, 11, 20, 12);
const JAN_1 = Date.UTC(2027, 0, 1, 0, 1);

describe('the relay fallback cap', () => {
  it('is 10 GB a month per host, one constant', () => {
    expect(FALLBACK_CAP_BYTES).toBe(10 * GB);
  });

  it('lets traffic through untouched under the cap', () => {
    const meter = new FallbackMeter({ cap: 1000, throttleBytesPerS: 100 });

    expect(meter.add(400, DEC_20)).toBe(0);
    expect(meter.add(600, DEC_20)).toBe(0);
  });

  it('slows traffic past the cap in proportion to its size, and never cuts it', () => {
    const meter = new FallbackMeter({ cap: 1000, throttleBytesPerS: 100 });
    meter.add(1000, DEC_20);

    expect(meter.add(250, DEC_20)).toBe(2500);
    expect(meter.add(1, DEC_20)).toBeGreaterThan(0);
  });

  it('starts again each calendar month', () => {
    const meter = new FallbackMeter({ cap: 1000, throttleBytesPerS: 100 });
    meter.add(5000, DEC_20);

    expect(meter.add(10, JAN_1)).toBe(0);
    expect(meter.state()).toEqual({ month: '2027-01', bytes: 10 });
  });

  it('resumes from what was saved, and only for the same month', () => {
    const meter = new FallbackMeter({ cap: 1000, throttleBytesPerS: 100 });
    meter.load({ month: '2026-12', bytes: 990 });

    expect(meter.add(20, DEC_20)).toBeGreaterThan(0);

    const fresh = new FallbackMeter({ cap: 1000, throttleBytesPerS: 100 });
    fresh.load({ month: '2026-11', bytes: 5000 });

    expect(fresh.add(20, DEC_20)).toBe(0);
  });

  it('says when enough unsaved traffic has built up to be saved', () => {
    const meter = new FallbackMeter({ cap: GB, throttleBytesPerS: THROTTLE_BYTES_PER_S });

    meter.add(10, DEC_20);
    expect(meter.dirty()).toBe(false);

    meter.add(300 * 1024, DEC_20);
    expect(meter.dirty()).toBe(true);

    meter.saved();
    expect(meter.dirty()).toBe(false);
  });
});
