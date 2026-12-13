import { describe, expect, it } from 'vitest';
import { starVisible } from './star-prompt';
import { starPromptAllowed } from './host/star-prompt';

const ready = { allowed: true, done: false, edited: true };

describe('star prompt visibility', () => {
  it('shows after the first applied edit', () => {
    expect(starVisible(ready)).toBe(true);
  });

  it('waits for an edit', () => {
    expect(starVisible({ ...ready, edited: false })).toBe(false);
  });

  it('never returns after a click or a dismissal', () => {
    expect(starVisible({ ...ready, done: true })).toBe(false);
  });

  it('stays hidden where the host does not allow it', () => {
    expect(starVisible({ ...ready, allowed: false })).toBe(false);
  });
});

describe('star prompt environments', () => {
  it.each([
    ['telemetry off', { FEEGA_TELEMETRY: '0' }],
    ['do not track', { DO_NOT_TRACK: '1' }],
    ['internal', { FEEGA_INTERNAL: '1' }],
    ['CI', { CI: 'true' }]
  ])('is silent with %s', (_name, env) => {
    expect(starPromptAllowed(env)).toBe(false);
  });

  it('is allowed in an ordinary environment', () => {
    expect(starPromptAllowed({})).toBe(true);
  });
});
