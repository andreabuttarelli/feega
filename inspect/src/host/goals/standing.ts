import { neverAgainStore } from '../never-again/never-again-store';
import { goalsStore } from './goals-store';

export function standingFor(root: () => string): () => Promise<string | null> {
  const goals = goalsStore(root);
  const never = neverAgainStore(root);

  return async () => [await goals.prompt(), await never.prompt()].filter(Boolean).join('\n\n') || null;
}
