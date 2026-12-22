import { SURPRISE, type Goal } from '../welcome/welcome';

export function choiceAt(key: string, goals: Goal[]): Goal | typeof SURPRISE | null {
  const at = /^[1-9]$/.test(key) ? Number(key) : 0;

  return at === 1 ? SURPRISE : (goals[at - 2] ?? null);
}
