import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { SIGNALS_DIR } from '../signals/signal-store';

export const RUN_FILE = join(SIGNALS_DIR, 'wake-run.json');

export type RunInfo = { agent: string; line: string };

export function runStatus(root: string) {
  const path = join(root, RUN_FILE);

  return {
    set: async (info: RunInfo | null): Promise<void> => {
      if (!info) {
        await rm(path, { force: true });

        return;
      }
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify(info));
    },
    read: async (): Promise<RunInfo | null> => {
      try {
        const raw = JSON.parse(await readFile(path, 'utf8')) as Partial<RunInfo>;

        return typeof raw.agent === 'string' && typeof raw.line === 'string' ? { agent: raw.agent, line: raw.line } : null;
      } catch {
        return null;
      }
    }
  };
}
