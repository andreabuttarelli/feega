import { describe, expect, it } from 'vitest';
import { WakeResult } from '../../inspect/src/host/wake/wake';
import { Schedule } from './args';
import { DEFAULTS, type WakeSettings } from '../../inspect/src/host/wake/settings';
import { runWake, runWakeSettings } from './wake-cli';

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

  it('says one line when an agent has a question', async () => {
    const { done, said } = run(WakeResult.Asked);

    expect(await done).toBe(0);
    expect(said).toEqual(['feega: an agent has a question for you in /app']);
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

describe('npx feega wake settings', () => {
  const NOW = Date.parse('2026-12-20T10:00:00.000Z');

  function settings(edit: Parameters<typeof runWakeSettings>[0]['edit'], root: string | null = '/app') {
    const said: string[] = [];
    const kept = { current: DEFAULTS as WakeSettings };

    return { said, kept, done: runWakeSettings({ dir: '/app', edit, find: async () => root, store: () => ({ load: async () => kept.current, save: async (next) => void (kept.current = next) }), now: () => NOW, say: (line) => said.push(line) }) };
  }

  it('prints the status without changing anything', async () => {
    const { done, said, kept } = settings(null);

    expect(await done).toBe(0);
    expect(said.join('\n')).toContain('daily budget: 0 of 3 runs used');
    expect(kept.current).toBe(DEFAULTS);
  });

  it('saves a change and prints the new status', async () => {
    const { done, said, kept } = settings({ budget: 5 });

    expect(await done).toBe(0);
    expect(kept.current.dailyBudget).toBe(5);
    expect(said.join('\n')).toContain('of 5 runs used');
  });

  it('fails when the folder has no app', async () => {
    expect(await settings(null, null).done).toBe(1);
  });
});
