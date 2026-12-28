import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { goalsPrompt, isGoal, type Goal } from '../../goals/goals';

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

export function goalsStore(root: () => string) {
  const load = () => loadGoals(root());

  const prompt = async (): Promise<string | null> => goalsPrompt(await load());

  return { load, prompt };
}
