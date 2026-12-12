import { Screen } from './swarm-scenario';
import { Trait, type Mood } from '../swarm/mood';
import type { LivePersona } from '../swarm/types';

const TRAITS = [Trait.Skeptical, Trait.Neutral, Trait.Hurried, Trait.Eager, Trait.Neutral, Trait.Skeptical];

export enum PilotKind {
  Agent = 'agent',
  Demo = 'demo'
}

export const MAX_STEPS = 12;
export const MAX_PERSONAS = 6;

export type GoalRow = { goal: string; screen: Screen; name?: string; start?: string; mood?: Mood; brief?: string; seed?: string };

export const SUGGESTED: { label: string; goal: string; screen: Screen }[] = [
  { label: 'Sign up', goal: 'Sign up for the product from the landing page and finish onboarding', screen: Screen.Desktop },
  { label: 'Find the price', goal: 'Find out how much it costs', screen: Screen.Phone },
  { label: 'Get in touch', goal: 'Contact the team with a question', screen: Screen.Desktop }
];

const LOOKS: { name: string; color: string }[] = [
  { name: 'Ada', color: '#ff6a1a' },
  { name: 'Bo', color: '#3d7bff' },
  { name: 'Cleo', color: '#1fa971' },
  { name: 'Dev', color: '#8a8a8a' },
  { name: 'Eli', color: '#e8b400' },
  { name: 'Fay', color: '#ef476f' }
];

export function personasOf(rows: GoalRow[], start: string): LivePersona[] {
  return rows
    .map((row) => ({ ...row, goal: row.goal.trim() }))
    .filter((row) => row.goal !== '')
    .slice(0, MAX_PERSONAS)
    .map((row, index) => {
      const name = row.name ?? LOOKS[index].name;

      return { id: name.toLowerCase(), name, goal: row.goal, screen: row.screen, color: LOOKS[index].color, initial: name[0], start: row.start ?? start, maxSteps: MAX_STEPS, trait: TRAITS[index], ...(row.mood ? { mood: row.mood } : {}), ...(row.brief ? { brief: row.brief } : {}), ...(row.seed ? { seed: row.seed } : {}) };
    });
}
