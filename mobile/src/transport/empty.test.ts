import { describe, expect, it } from 'vitest';
import { EmptyTransport } from './empty';
import { Verdict } from './types';

describe('EmptyTransport, for a signed-in user with no computer yet', () => {
  it('lists nothing instead of failing', async () => {
    const empty = new EmptyTransport();

    expect(await empty.listThreads()).toEqual([]);
    expect(await empty.proposals()).toEqual([]);
    expect(await empty.history()).toEqual([]);
  });

  it('says to connect a computer when asked to act', async () => {
    const empty = new EmptyTransport();

    await expect(empty.send()).rejects.toThrow(/connect a computer/i);
    await expect(empty.decide('p', Verdict.Accept)).rejects.toThrow(/connect a computer/i);
  });
});
