import { describe, expect, it } from 'vitest';
import { MIN_FEEGA_VERSION, pairHint } from './pair-hint';

describe('pairHint', () => {
  it('names the Feega version the phone needs, not a command that may install an older one', () => {
    expect(pairHint()).toContain(`Feega ${MIN_FEEGA_VERSION} or later`);
    expect(pairHint()).not.toContain('@latest');
  });
});
