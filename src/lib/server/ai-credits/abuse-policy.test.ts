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

describe('offering the models through the gateway', () => {
  it.each([{ AI_GATEWAY_API_KEY: 'gw-key' }, { VERCEL: '1' }, { VERCEL_OIDC_TOKEN: 'oidc' }])('is on with the switch and %o, no Anthropic key needed', (auth) => {
    expect(aiOffered({ [SWITCH_VAR]: '1', ...auth })).toBe(true);
  });

  it('is off with those but without the switch', () => {
    expect(aiOffered({ AI_GATEWAY_API_KEY: 'gw-key', VERCEL: '1' })).toBe(false);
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

describe('models of other makers', () => {
  const on = { FEEGA_AI_ENABLED: '1', AI_GATEWAY_API_KEY: 'k' };

  it('are off unless FEEGA_AI_MODELS is all', async () => {
    const { modelsOffered } = await import('./abuse-policy');

    expect(modelsOffered(on)).toBe(false);
    expect(modelsOffered({ ...on, FEEGA_AI_MODELS: 'all' })).toBe(true);
    expect(modelsOffered({ FEEGA_AI_MODELS: 'all' })).toBe(false);
  });
});
