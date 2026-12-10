import { describe, expect, it } from 'vitest';
import { Waited, untilSignedIn } from './connect-wait';

const instant = async () => undefined;

describe('untilSignedIn', () => {
  it('waits for the other tab to connect GitHub', async () => {
    const answers = [false, false, true];

    const out = await untilSignedIn({ signedIn: async () => answers.shift() ?? true, sleep: instant, everyMs: 1, attempts: 10 });

    expect(out).toBe(Waited.SignedIn);
    expect(answers).toEqual([]);
  });

  it('keeps waiting through a failed check', async () => {
    let calls = 0;

    const out = await untilSignedIn({ signedIn: async () => (++calls === 1 ? Promise.reject(new Error('offline')) : true), sleep: instant, everyMs: 1, attempts: 5 });

    expect(out).toBe(Waited.SignedIn);
  });

  it('gives up after the attempts', async () => {
    expect(await untilSignedIn({ signedIn: async () => false, sleep: instant, everyMs: 1, attempts: 3 })).toBe(Waited.GaveUp);
  });
});
