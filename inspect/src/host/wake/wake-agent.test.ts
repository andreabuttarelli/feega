import { describe, expect, it } from 'vitest';
import { SignalKind } from '../signals/signal';
import type { Job } from './wake';
import { promptOf } from './wake-agent';

const job: Job = {
  request: { agent: 'designer', signal: { kind: SignalKind.NewCommits, route: '/', fingerprint: 'fp1' } },
  variant: 'v1',
  tokenCap: 50_000
};

describe('wake prompt standing instructions', () => {
  it('adds nothing when the never-again list is empty', () => {
    const without = promptOf('Keep spacing clean.', job, null);
    const withNull = promptOf('Keep spacing clean.', job, null, null);

    expect(withNull).toBe(without);
  });

  it('includes the never-again standing instructions when present', () => {
    const standing = 'Never suggest, propose, or offer any of the following (the user asked never to see these again):\n- dark mode toggle';

    const built = promptOf('Keep spacing clean.', job, null, standing);

    expect(built).toContain('Keep spacing clean.');
    expect(built).toContain(standing);
  });
});
