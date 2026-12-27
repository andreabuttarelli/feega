import { execFile } from 'node:child_process';
import { Stored } from './platform';
import { commandLineOf, processAlive, killTree } from './process-tree';

export type Memo = { get: <T>(key: string) => T | undefined; update: (key: string, value: unknown) => Thenable<void> | Promise<void> };
type Tracked = { pid: number; app: string; owner?: number };
export type Processes = { command: (pid: number) => Promise<string>; kill: (pid: number) => void };

const KEY = Stored.Pids;

const tracked = (memo: Memo) => memo.get<Tracked[]>(KEY) ?? [];

export const remember = (memo: Memo, pid: number, app: string) => memo.update(KEY, [...tracked(memo).filter((t) => t.pid !== pid), { pid, app, owner: process.pid }]);

export const forget = (memo: Memo, pid: number) => memo.update(KEY, tracked(memo).filter((t) => t.pid !== pid));

const SYSTEM: Processes = {
  command: (pid) => {
    const [bin, args] = commandLineOf(pid);
    return new Promise((resolve) => execFile(bin, args, (_e, out) => resolve(String(out ?? '').trim())));
  },
  kill: (pid) => killTree(pid, 'SIGKILL')
};

export async function killOrphans(memo: Memo, processes: Processes = SYSTEM): Promise<void> {
  const left = tracked(memo).filter(({ owner }) => owner === undefined || !processAlive(owner));
  for (const { pid, app } of left) {
    if (app && (await processes.command(pid)).includes(app)) {
      processes.kill(pid);
    }
  }
  const gone = new Set(left.map(({ pid }) => pid));
  await memo.update(KEY, tracked(memo).filter(({ pid }) => !gone.has(pid)));
}
