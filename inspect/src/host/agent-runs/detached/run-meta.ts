import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export enum RunPhase {
  Starting = 'starting',
  Working = 'working',
  Idle = 'idle'
}

export type RunMeta = { chat: string; pid: number; cwd: string; startedAt: number; phase: RunPhase; endedAt: number | null; sessionId: string | null };

export const writeMeta = (path: string, meta: RunMeta) => {
  const next = `${path}.${process.pid}.tmp`;
  writeFileSync(next, JSON.stringify(meta));
  renameSync(next, path);
};

export const readMeta = (path: string): RunMeta | null => {
  if (!existsSync(path)) {
    return null;
  }

  try {
    return JSON.parse(readFileSync(path, 'utf8')) as RunMeta;
  } catch {
    return null;
  }
};
