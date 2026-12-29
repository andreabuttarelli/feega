import { describe, expect, it } from 'vitest';
import { beatSequence } from './beat';
import { FACES } from './features';
import { CLASSIC_FACE } from './feego';

describe('beatSequence', () => {
  it('walks every expression once before repeating', () => {
    const next = beatSequence(CLASSIC_FACE, 7);
    const seen = Object.keys(FACES).map(() => next(0).face);

    expect(seen).toEqual(Object.keys(FACES));
    expect(next(0).face).toBe(seen[0]);
  });
});
