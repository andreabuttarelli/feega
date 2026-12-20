import { describe, expect, it } from 'vitest';
import { WakeResult } from '../../inspect/src/host/wake/wake';
import { Schedule } from './args';
import { runWake } from './wake-cli';

const run = (result: WakeResult, root: string | null = '/app') => {
  const said: string[] = [];
  const woken: string[] = [];

  return {
    said,
    woken,
    done: runWake({ dir: '/app', schedule: Schedule.Now, find: async () => root, wake: async (found) => (woken.push(found), result), register: async () => undefined, say: (line) => said.push(line) })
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

  it('with --install prints the macOS disclosure first, then registers, and never wakes', async () => {
    const said: string[] = [];
    const steps: string[] = [];

    const code = await runWake({
      dir: '/app',
      schedule: Schedule.Install,
      find: async () => '/app',
      wake: async () => WakeResult.Idle,
      register: async (mode) => void steps.push(`${mode}:${said.length}`),
      disclosure: 'Background Items notice',
      say: (line) => said.push(line)
    });

    expect(code).toBe(0);
    expect(said[0]).toBe('feega: Background Items notice');
    expect(steps).toEqual(['install:1']);
    expect(said.at(-1)).toBe('feega: installed. It checks every 30 minutes; undo with feega wake --uninstall');
  });

  it('with --uninstall removes the job', async () => {
    const steps: string[] = [];

    await runWake({ dir: '/app', schedule: Schedule.Uninstall, find: async () => '/app', wake: async () => WakeResult.Idle, register: async (mode) => void steps.push(mode), say: () => undefined });

    expect(steps).toEqual(['uninstall']);
  });
});
