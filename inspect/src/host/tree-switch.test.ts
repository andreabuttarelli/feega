import { describe, expect, it } from 'vitest';
import { SwitchPhase, switching, type TreeSwitch } from './tree-switch';

describe('switching', () => {
  it('tells the view it is moving before the work starts, then idle', async () => {
    const posts: TreeSwitch[] = [];
    let seenWhileWorking: TreeSwitch | undefined;

    await switching((state) => void posts.push(state), 'run1', async () => {
      seenWhileWorking = posts.at(-1);
    });

    expect(seenWhileWorking).toEqual({ phase: SwitchPhase.Moving, run: 'run1', error: null });
    expect(posts.at(-1)).toEqual({ phase: SwitchPhase.Idle, run: null, error: null });
  });

  it('shows the error to the user instead of swallowing it', async () => {
    const posts: TreeSwitch[] = [];

    const done = await switching((state) => void posts.push(state), 'run1', async () => {
      throw new Error('dev server did not start');
    });

    expect(done).toBe(false);
    expect(posts.at(-1)).toEqual({ phase: SwitchPhase.Failed, run: 'run1', error: 'dev server did not start' });
  });

  it('reports success', async () => {
    expect(await switching(() => undefined, null, async () => undefined)).toBe(true);
  });
});
