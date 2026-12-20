import { describe, expect, it } from 'vitest';
import { WakeResult } from '../../inspect/src/host/wake/wake';
import { runWake } from './wake-cli';

const run = (result: WakeResult, root: string | null = '/app') => {
  const said: string[] = [];
  const woken: string[] = [];

  return {
    said,
    woken,
    done: runWake({ dir: '/app', find: async () => root, wake: async (found) => (woken.push(found), result), say: (line) => said.push(line) })
  };
};

describe('npx feega wake', () => {
  it('exits 0 and says nothing when nothing changed', async () => {
    const { done, said, woken } = run(WakeResult.Idle);

    expect(await done).toBe(0);
    expect(said).toEqual([]);
    expect(woken).toEqual(['/app']);
  });

  it('exits 0 and says nothing when another wakeup is running', async () => {
    const { done, said } = run(WakeResult.Busy);

    expect(await done).toBe(0);
    expect(said).toEqual([]);
  });

  it('says one line when a proposal is ready', async () => {
    const { done, said } = run(WakeResult.Worked);

    expect(await done).toBe(0);
    expect(said).toEqual(['feega: a proposal is ready in /app']);
  });

  it('fails when the folder has no app', async () => {
    const { done, said } = run(WakeResult.Idle, null);

    expect(await done).toBe(1);
    expect(said).toEqual(['feega: no app found in /app']);
  });
});
