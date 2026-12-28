import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { changeGoals, goalsPrompt, isGoal, type Changed, type Goal, type GoalChange } from '../../goals/goals';
import { writeAtomic } from '../settings-safe/atomic-write';

export const GOALS_FILE = '.feega/goals.json';

const ID_CHARS = 8;

export const newGoalId = (): string => randomUUID().slice(0, ID_CHARS);

export const serializeGoals = (goals: Goal[]): string => `${JSON.stringify(goals, null, 2)}\n`;

export async function loadGoals(root: string): Promise<Goal[]> {
  const text = await readFile(join(root, GOALS_FILE), 'utf8').catch(() => null);
  if (text === null) {
    return [];
  }
  try {
    const raw = JSON.parse(text) as unknown;

    return Array.isArray(raw) ? raw.filter(isGoal) : [];
  } catch {
    return [];
  }
}

export function goalsStore(root: () => string, now: () => number = Date.now) {
  let queue: Promise<unknown> = Promise.resolve();

  const change = (ask: GoalChange): Promise<Changed> => {
    const run = queue.then(async () => {
      const out = changeGoals(await loadGoals(root()), ask, { now: now(), newId: newGoalId });
      if (out.ok) {
        await writeAtomic(join(root(), GOALS_FILE), serializeGoals(out.goals));
      }

      return out;
    });
    queue = run.catch(() => undefined);

    return run;
  };

  const load = () => loadGoals(root());

  const prompt = async (): Promise<string | null> => goalsPrompt(await load());

  return { load, change, prompt };
}
