import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REPORT_SETTLE_MS, settled } from './onboarding-settle.svelte';

let stop: (() => void) | null = null;

afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

function observe() {
  const source = $state<{ value: number | null }>({ value: null });
  let out!: { readonly value: number | null };
  stop = $effect.root(() => {
    out = settled(() => source.value, REPORT_SETTLE_MS);
  });
  flushSync();

  return { source, out };
}

describe('settled', () => {
  it('gives the first value at once, so the first numbers do not wait', () => {
    vi.useFakeTimers();
    const { source, out } = observe();
    source.value = 3;
    flushSync();

    expect(out.value).toBe(3);
  });

  it('gives the latest value once per window after the first, even while it keeps changing', async () => {
    vi.useFakeTimers();
    const { source, out } = observe();
    source.value = 17;
    flushSync();
    await vi.advanceTimersByTimeAsync(REPORT_SETTLE_MS - 100);
    source.value = 12;
    flushSync();

    expect(out.value).toBe(17);

    await vi.advanceTimersByTimeAsync(100);

    expect(out.value).toBe(12);

    source.value = 20;
    flushSync();
    await vi.advanceTimersByTimeAsync(REPORT_SETTLE_MS);

    expect(out.value).toBe(20);
  });

  it('drops back to nothing when the value goes away', async () => {
    vi.useFakeTimers();
    const { source, out } = observe();
    source.value = 4;
    flushSync();
    await vi.advanceTimersByTimeAsync(REPORT_SETTLE_MS);
    source.value = null;
    flushSync();

    expect(out.value).toBeNull();
  });
});
