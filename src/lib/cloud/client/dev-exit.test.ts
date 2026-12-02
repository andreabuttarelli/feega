import { describe, expect, it, vi } from 'vitest';
import { tailOf, watchExit } from './dev-exit';

describe('tailOf', () => {
  it('keeps the last non-empty lines', () => {
    expect(tailOf('a\n\nb\nc\nd\n', 2)).toBe('c\nd');
  });
});

describe('watchExit', () => {
  it('reports the exit code and the last log lines when the process ends after ready', async () => {
    const onExit = vi.fn();

    await watchExit({ exit: Promise.resolve(137) }, () => 'boot\ncrash line', onExit);

    expect(onExit).toHaveBeenCalledWith({ code: 137, tail: 'boot\ncrash line' });
  });

  it('stays silent while the process runs', async () => {
    const onExit = vi.fn();

    void watchExit({ exit: new Promise<number>(() => undefined) }, () => '', onExit);
    await Promise.resolve();

    expect(onExit).not.toHaveBeenCalled();
  });
});
