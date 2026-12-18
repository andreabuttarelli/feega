import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Watch } from '../file-watch';
import { Place, Reason } from './settings-backup';
import { settingsGuard } from './settings-guard';

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'feega-guard-root-'));
  const home = await mkdtemp(join(tmpdir(), 'feega-guard-home-'));
  dirs.push(root, home);
  await mkdir(join(root, '.feega'), { recursive: true });
  await writeFile(join(root, '.feega', 'swarm.json'), '{"n":1}');

  return { root, home };
}

const manualWatch = () => {
  let fire = () => undefined as void;
  const watch: Watch = (_root, changed) => ((fire = changed), { dispose: () => undefined });

  return { watch, fire: () => fire() };
};

const homeCount = async (guard: Awaited<ReturnType<typeof settingsGuard>>) => (await guard.list()).filter((s) => s.place === Place.Home).length;

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('settings guard', () => {
  it('takes a snapshot at start', async () => {
    const { root, home } = await project();

    const guard = await settingsGuard({ root, home, watch: manualWatch().watch, debounceMs: 5 });

    expect(await homeCount(guard)).toBe(1);
    guard.dispose();
  });

  it('backs up a burst of settings changes once, after the debounce', async () => {
    const { root, home } = await project();
    const watching = manualWatch();
    const guard = await settingsGuard({ root, home, watch: watching.watch, debounceMs: 20 });

    await writeFile(join(root, '.feega', 'swarm.json'), '{"n":2}');
    watching.fire();
    watching.fire();
    watching.fire();
    expect(await homeCount(guard)).toBe(1);
    await later(80);

    expect(await homeCount(guard)).toBe(2);
    guard.dispose();
  });

  it('snapshots before running a destructive action, and runs it after', async () => {
    const { root, home } = await project();
    const guard = await settingsGuard({ root, home, watch: manualWatch().watch, debounceMs: 5 });
    await writeFile(join(root, '.feega', 'swarm.json'), '{"n":7}');
    const order: string[] = [];

    await guard.before(Reason.Discard, async () => {
      order.push(`snapshots:${await homeCount(guard)}`);
      await rm(join(root, '.feega'), { recursive: true });
    });

    expect(order).toEqual(['snapshots:2']);
    expect((await guard.list())[0].reason).toBe(Reason.Discard);
    guard.dispose();
  });
});
