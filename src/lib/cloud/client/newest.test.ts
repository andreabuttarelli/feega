import { describe, expect, it, vi } from 'vitest';
import { newest } from './newest';

const later = <T>() => {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (settle = resolve));

  return { promise, settle };
};

describe('only the newest answer counts', () => {
  it('drops an answer that arrives after a newer one was asked', async () => {
    const use = vi.fn();
    const answers = newest<string>(use);
    const [old, fresh] = [later<string>(), later<string>()];
    const first = answers.take(() => old.promise);
    const second = answers.take(() => fresh.promise);

    fresh.settle('fresh');
    old.settle('old');
    await Promise.all([first, second]);

    expect(use.mock.calls).toEqual([['fresh']]);
  });

  it('drops an answer on its way when something newer is already known', async () => {
    const use = vi.fn();
    const answers = newest<string>(use);
    const old = later<string>();
    const asked = answers.take(() => old.promise);

    answers.outdate();
    old.settle('old');
    await asked;

    expect(use).not.toHaveBeenCalled();
  });

  it('asks nothing on a tick while an answer is on its way, then asks again', async () => {
    const ask = vi.fn(() => Promise.resolve('now'));
    const answers = newest<string>(vi.fn());
    const slow = later<string>();
    const asked = answers.take(() => slow.promise);

    await answers.tick(ask);
    expect(ask).not.toHaveBeenCalled();

    slow.settle('slow');
    await asked;
    await answers.tick(ask);
    expect(ask).toHaveBeenCalledOnce();
  });
});
