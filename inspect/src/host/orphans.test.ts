import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { killOrphans, remember, type Memo } from './orphans';
import { Stored } from './platform';

const APP = '/work/site';
const LEFT = 4242;
const DEAD_OWNER = spawnSync(process.execPath, ['-e', '']).pid;

function setup(list: unknown[] = []) {
  const stored = new Map<string, unknown>([[Stored.Pids, list]]);
  const killed: number[] = [];
  const memo: Memo = { get: <T>(key: string) => stored.get(key) as T, update: async (key, value) => void stored.set(key, value) };

  return { memo, stored, killed, processes: { command: async () => `vite ${APP}`, kill: (pid: number) => void killed.push(pid) } };
}

it('stops the server of a Feega that is gone', async () => {
  const { memo, stored, killed, processes } = setup([{ pid: LEFT, app: APP, owner: DEAD_OWNER }]);

  await killOrphans(memo, processes);

  expect(killed).toEqual([LEFT]);
  expect(stored.get(Stored.Pids)).toEqual([]);
});

it('leaves the server of another Feega open on the same folder', async () => {
  const { memo, stored, killed, processes } = setup();
  await remember(memo, LEFT, APP);

  await killOrphans(memo, processes);

  expect(killed).toEqual([]);
  expect(stored.get(Stored.Pids)).toMatchObject([{ pid: LEFT }]);
});
