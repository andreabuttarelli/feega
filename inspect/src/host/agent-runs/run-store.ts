import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RunPullRequest, RunStatus } from './run-view';
import type { Checkout } from './worktrees';

const SUFFIX = '.run.json';

export type SavedRun = { id: string; project: string; chat: string; agent: string; into: string | null; prompt: string; status: RunStatus; summary: string; plan: string[]; note: string | null; pr: RunPullRequest | null; checkout: Checkout };

export type RunStore = { load: () => SavedRun[]; save: (run: Omit<SavedRun, 'project'>) => void; forget: (id: string) => void };

const readRun = (path: string): SavedRun | null => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as SavedRun;
  } catch {
    return null;
  }
};

const allIn = (dir: string): SavedRun[] => (existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(SUFFIX)).flatMap((name) => readRun(join(dir, name)) ?? []) : []);

export const savedProjects = (dir: string): string[] => [...new Set(allIn(dir).map((run) => run.project))];

export const fileRunStore = (dir: string, project: string): RunStore => ({
  load: () => allIn(dir).filter((run) => run.project === project),
  save: (run) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${run.id}${SUFFIX}`), JSON.stringify({ ...run, project }));
  },
  forget: (id) => rmSync(join(dir, `${id}${SUFFIX}`), { force: true })
});
