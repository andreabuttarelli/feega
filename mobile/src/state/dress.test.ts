import { describe, expect, it } from 'vitest';
import { dresser } from './dress';

const look = (shape: string) => ({ shape, color: '#ff5100', face: 'happy' });

const held = () => {
  const asked: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const shown: (string | undefined)[] = [];
  const failures: string[] = [];
  const dress = dresser(
    () => new Promise<void>((resolve, reject) => void asked.push({ resolve, reject })),
    (worn) => shown.push(worn?.shape),
    (failure) => failures.push(failure)
  );

  return { asked, shown, failures, dress };
};

describe('picking two looks quickly', () => {
  it('keeps the second when the first is refused late', async () => {
    const { asked, shown, failures, dress } = held();
    const first = dress(look('ball'));
    const second = dress(look('hexagon'));

    asked[1].resolve();
    asked[0].reject(new Error('late'));
    await Promise.all([first, second]);

    expect(shown.at(-1)).toBe('hexagon');
    expect(failures.at(-1)).toBe('');
  });

  it('goes back to the last saved look when the newest is refused', async () => {
    const { asked, shown, failures, dress } = held();
    const first = dress(look('ball'));
    asked[0].resolve();
    await first;
    const second = dress(look('hexagon'));
    asked[1].reject(new Error('no'));
    await second;

    expect(shown.at(-1)).toBe('ball');
    expect(failures.at(-1)).toBe('no');
  });
});
