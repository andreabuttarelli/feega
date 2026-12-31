import { usedAgents } from '../../../../inspect/src/host/peer/kept';
import type { Settings } from '../store';
import { agentChoices } from './agent-link';

const CREDITS = 'feega';

type Known = { chosen: string | null; installed: { id: string }[]; dirs: string[]; usedIn: (dir: string) => string[] };

export function defaultAgent({ chosen, installed, dirs, usedIn }: Known): string | null {
  const works = (id: string) => installed.some((agent) => agent.id === id);
  if (chosen === CREDITS || (chosen !== null && works(chosen))) {
    return chosen;
  }
  for (const dir of dirs) {
    const used = usedIn(dir).find(works);
    if (used) {
      return used;
    }
  }

  return installed[0]?.id ?? null;
}

export const agentNow = ({ agent, recents }: Pick<Settings, 'agent' | 'recents'>, env: NodeJS.ProcessEnv): string | null =>
  defaultAgent({ chosen: agent, installed: agentChoices(), dirs: recents.map(({ dir }) => dir), usedIn: (dir) => usedAgents(dir, env) });
