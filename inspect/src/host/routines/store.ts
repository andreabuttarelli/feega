import { appendFile, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { plainName } from '../plain-name';
import { writeAtomic } from '../settings-safe/atomic-write';
import { Outcome } from './outcome';
import type { NextRuns } from './ticker';
import { parseRoutine, routineProblem, serializeRoutine, type Routine, type TriggerKind } from './routine';

export { Outcome };

export const ROUTINES_DIR = join('.feega', 'routines');

const NEXT_FILE = '.next.json';
const FOLLOWS_FILE = join('.feega', 'follows.json');
const ZONE_FILE = '.zone';
const IGNORE_FILE = '.gitignore';
const IGNORED = `${NEXT_FILE}\n${ZONE_FILE}\n.hooks.json\n*.runs.jsonl\n`;
const SUFFIX = '.json';
const RUNS_SUFFIX = '.runs.jsonl';
const DAY_CHARS = 10;

export type Run = { at: string; trigger: TriggerKind; digest: string; agent: string; outcome: Outcome; tokens?: number; proposals: string[]; note?: string };

const fileOf = (root: string, name: string): string => join(root, ROUTINES_DIR, name);

export async function loadRoutines(root: string): Promise<Routine[]> {
  const names = (await readdir(fileOf(root, '')).catch(() => [] as string[])).filter((name) => name.endsWith(SUFFIX) && !name.startsWith('.')).sort();
  const loaded = await Promise.all(names.map(async (name) => parseRoutine(name.slice(0, -SUFFIX.length), await readFile(fileOf(root, name), 'utf8').catch(() => ''))));

  return loaded.filter((routine): routine is Routine => routine !== null);
}

export type RoutineProblem = { id: string; problem: string };

export async function loadProblems(root: string): Promise<RoutineProblem[]> {
  const names = (await readdir(fileOf(root, '')).catch(() => [] as string[])).filter((name) => name.endsWith(SUFFIX) && !name.startsWith('.') && !name.endsWith(RUNS_SUFFIX)).sort();
  const found = await Promise.all(
    names.map(async (name) => {
      const id = name.slice(0, -SUFFIX.length);
      const problem = routineProblem(id, await readFile(fileOf(root, name), 'utf8').catch(() => ''));

      return problem === null ? [] : [{ id, problem }];
    })
  );

  return found.flat();
}

export async function ignoreLocal(root: string): Promise<void> {
  await mkdir(fileOf(root, ''), { recursive: true });
  await writeAtomic(fileOf(root, IGNORE_FILE), IGNORED);
}

export async function saveRoutine(root: string, routine: Routine): Promise<void> {
  await ignoreLocal(root);
  await writeAtomic(fileOf(root, `${plainName(routine.id)}${SUFFIX}`), serializeRoutine(routine));
}

export async function deleteRoutine(root: string, id: string): Promise<void> {
  plainName(id);
  await Promise.all([rm(fileOf(root, `${id}${SUFFIX}`), { force: true }), rm(fileOf(root, `${id}${RUNS_SUFFIX}`), { force: true })]);
}

export async function loadNext(root: string): Promise<NextRuns> {
  try {
    return JSON.parse(await readFile(fileOf(root, NEXT_FILE), 'utf8')) as NextRuns;
  } catch {
    return {};
  }
}

export async function saveNext(root: string, next: NextRuns): Promise<void> {
  await ignoreLocal(root);
  await writeAtomic(fileOf(root, NEXT_FILE), `${JSON.stringify(next)}\n`);
}

export type Follows = { muted: string[]; choices: Record<string, Record<string, string>> };

export async function loadFollows(root: string): Promise<Follows> {
  try {
    const { muted, choices } = JSON.parse(await readFile(join(root, FOLLOWS_FILE), 'utf8')) as { muted?: unknown; choices?: unknown };

    return { muted: Array.isArray(muted) ? muted.filter((one): one is string => typeof one === 'string') : [], choices: choices && typeof choices === 'object' ? (choices as Follows['choices']) : {} };
  } catch {
    return { muted: [], choices: {} };
  }
}

export async function saveFollows(root: string, follows: Follows): Promise<void> {
  await mkdir(join(root, '.feega'), { recursive: true });
  await writeAtomic(join(root, FOLLOWS_FILE), `${JSON.stringify(follows)}\n`);
}

export async function loadZone(root: string): Promise<string | null> {
  return readFile(fileOf(root, ZONE_FILE), 'utf8').catch(() => null);
}

export async function saveZone(root: string, zone: string): Promise<void> {
  await ignoreLocal(root);
  await writeAtomic(fileOf(root, ZONE_FILE), zone);
}

export async function appendRun(root: string, id: string, run: Run): Promise<void> {
  await ignoreLocal(root);
  await appendFile(fileOf(root, `${id}${RUNS_SUFFIX}`), `${JSON.stringify(run)}\n`);
}

export async function loadRuns(root: string, id: string): Promise<Run[]> {
  const text = await readFile(fileOf(root, `${id}${RUNS_SUFFIX}`), 'utf8').catch(() => '');

  return text.split('\n').flatMap((line) => {
    try {
      return line ? [JSON.parse(line) as Run] : [];
    } catch {
      return [];
    }
  });
}

const SPENT = new Set([Outcome.Proposed, Outcome.Nothing, Outcome.Failed]);

export function usedToday(runs: Run[], now: number): { runs: number; tokens: number } {
  const day = new Date(now).toISOString().slice(0, DAY_CHARS);
  const today = runs.filter((run) => run.at.startsWith(day) && SPENT.has(run.outcome));

  return { runs: today.length, tokens: today.reduce((sum, run) => sum + (run.tokens ?? 0), 0) };
}
