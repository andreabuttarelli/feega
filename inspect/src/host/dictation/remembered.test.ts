import { describe, expect, it } from 'vitest';
import { rememberedCheck } from './remembered';

const RETRY_MS = 30_000;

function rig(answers: boolean[]) {
  let now = 0;
  let asked = 0;
  const check = rememberedCheck(async () => answers[Math.min(asked++, answers.length - 1)], () => now, RETRY_MS);

  return { check, asked: () => asked, wait: (ms: number) => void (now += ms) };
}

describe('remembering whether Apple speech works', () => {
  it('asks once while it works', async () => {
    const t = rig([true]);
    await t.check();
    await t.check();

    expect(t.asked()).toBe(1);
  });

  it('shares one question between callers that ask together', async () => {
    const t = rig([true]);
    await Promise.all([t.check(), t.check(), t.check()]);

    expect(t.asked()).toBe(1);
  });

  it('keeps a no for a while, then asks again', async () => {
    const t = rig([false, true]);

    expect(await t.check()).toBe(false);
    t.wait(RETRY_MS - 1);
    expect(await t.check()).toBe(false);
    expect(t.asked()).toBe(1);
    t.wait(1);
    expect(await t.check()).toBe(true);
    expect(t.asked()).toBe(2);
  });
});
