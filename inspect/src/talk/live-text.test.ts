import { describe, expect, it } from 'vitest';
import { NO_LIVE_TEXT, mergeLive } from './live-text';

describe('live text', () => {
  it('shows each partial in place of the one before', () => {
    const first = mergeLive(NO_LIVE_TEXT, { text: 'make this', final: false });
    const second = mergeLive(first, { text: 'make this one bigger', final: false });

    expect(second).toEqual({ text: 'make this one bigger', final: false });
  });

  it('lets the final pass replace what the partials said', () => {
    const partial = mergeLive(NO_LIVE_TEXT, { text: 'make this wan bigger', final: false });

    expect(mergeLive(partial, { text: 'make this one bigger', final: true })).toEqual({ text: 'make this one bigger', final: true });
  });

  it('ignores a late partial once the final is in', () => {
    const done = mergeLive(NO_LIVE_TEXT, { text: 'make this one bigger', final: true });

    expect(mergeLive(done, { text: 'make this', final: false })).toBe(done);
  });
});
