import { describe, expect, it } from 'vitest';
import { atLeast, parseVersion, sameMajor } from './versions';

describe('versions', () => {
  it('reads the first version out of what a CLI prints', () => {
    expect(parseVersion('2.1.352 (Claude Code)')).toEqual([2, 1, 352]);
    expect(parseVersion('codex-cli 0.179.0')).toEqual([0, 179, 0]);
    expect(parseVersion('no version here')).toBeNull();
  });

  it('compares numbers, not text', () => {
    expect(atLeast('2.1.352', '2.1.327')).toBe(true);
    expect(atLeast('2.1.327', '2.1.327')).toBe(true);
    expect(atLeast('2.1.99', '2.1.327')).toBe(false);
    expect(atLeast('2.10.0', '2.9.9')).toBe(true);
    expect(atLeast('3.0', '2.9.9')).toBe(true);
  });

  it('treats an unreadable version as too old', () => {
    expect(atLeast('garbage', '2.1.327')).toBe(false);
  });

  it('tells whether two versions share a major', () => {
    expect(sameMajor('2.1.354', '2.1.327')).toBe(true);
    expect(sameMajor('3.0.0', '2.1.327')).toBe(false);
  });
});
