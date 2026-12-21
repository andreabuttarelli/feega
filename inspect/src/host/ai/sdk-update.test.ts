import { describe, expect, it } from 'vitest';
import { bundledCli, due, locked, LOCK_MS, newest, RECHECK_MS, retained } from './sdk-update';

describe('the SDK update policy', () => {
  it('checks at every open, then every few hours, and never when switched off', () => {
    expect(due(undefined, 0, true)).toBe(true);
    expect(due(0, RECHECK_MS - 1, true)).toBe(false);
    expect(due(0, RECHECK_MS, true)).toBe(true);
    expect(due(undefined, 0, false)).toBe(false);
  });

  it('lets one window download at a time, and frees a stale lock', () => {
    expect(locked(null, 0)).toBe(false);
    expect(locked(0, LOCK_MS - 1)).toBe(true);
    expect(locked(0, LOCK_MS)).toBe(false);
  });

  it('maps an SDK release to the Claude Code it bundles', () => {
    expect(bundledCli('0.3.360', '2.1.354')).toBe('2.1.360');
  });

  it('takes the newest stable release of the supported major, at least the minimum', () => {
    const published = ['0.3.354', '0.3.360', '0.3.361-beta.1', '1.0.0', '0.3.9'];
    expect(newest(published, '0.3.354')).toBe('0.3.360');
    expect(newest(['0.3.300'], '0.3.354')).toBeNull();
    expect(newest(['1.2.0', '1.10.0', '2.0.0'], '1.0.0')).toBe('1.10.0');
  });

  it('keeps the current and the previous copy and nothing else', () => {
    expect(retained({ current: '0.3.360', previous: '0.3.354' })).toEqual(['0.3.360', '0.3.354']);
    expect(retained({ current: '0.3.360' })).toEqual(['0.3.360']);
    expect(retained({})).toEqual([]);
  });
});
