import { describe, expect, it } from 'vitest';
import { ServerState } from '../messages';
import { troubleAfter } from './app-trouble';

const broken = { sentence: 'package.json has no dev script.' };

describe('what Feego knows is wrong with the app', () => {
  it('is kept, unchanged, while Feega tries again and fails the same way', () => {
    const first = troubleAfter(null, { state: ServerState.Stopped, problem: broken });
    const retrying = troubleAfter(first, { state: ServerState.Starting });

    expect(troubleAfter(retrying, { state: ServerState.Stopped, problem: { ...broken } })).toBe(first);
  });

  it('is gone once the app runs', () => {
    expect(troubleAfter(broken, { state: ServerState.Running })).toBeNull();
  });
});
