import { describe, expect, it } from 'vitest';
import { KEY_VAR, LIMITS, MAX_OUTPUT_TOKENS, SWITCH_VAR, aiOffered } from './abuse-policy';

describe('whether Feega models are offered at all', () => {
  it('is off when nothing is set', () => {
    expect(aiOffered({})).toBe(false);
  });

  it('is off without the switch, even with a key', () => {
    expect(aiOffered({ [KEY_VAR]: 'sk-test' })).toBe(false);
  });

  it('is off with the switch but no key', () => {
    expect(aiOffered({ [SWITCH_VAR]: '1' })).toBe(false);
    expect(aiOffered({ [SWITCH_VAR]: '1', [KEY_VAR]: '' })).toBe(false);
  });

  it.each(['1', 'true', 'TRUE', 'on'])('is on with the switch at %s and a key', (value) => {
    expect(aiOffered({ [SWITCH_VAR]: value, [KEY_VAR]: 'sk-test' })).toBe(true);
  });

  it.each(['0', 'false', 'off', 'no', ''])('is off with the switch at "%s"', (value) => {
    expect(aiOffered({ [SWITCH_VAR]: value, [KEY_VAR]: 'sk-test' })).toBe(false);
  });
});

describe('the limits', () => {
  it('give a team more room than one person, and a day more than a minute', () => {
    expect(LIMITS.orgMinute).toBeGreaterThan(LIMITS.userMinute);
    expect(LIMITS.orgDay).toBeGreaterThan(LIMITS.userDay);
    expect(LIMITS.userDay).toBeGreaterThan(LIMITS.userMinute);
    expect(MAX_OUTPUT_TOKENS).toBeGreaterThan(0);
  });
});
