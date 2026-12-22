import { DEFAULT_AGENTS } from '../agents/agent-def';
import { refusalOf, type Reach } from '../agents/agent-state';
import { loadAgents } from './agent-files';

export async function reachRefusal(root: string, slug: string, reach: Reach): Promise<string | null> {
  const found = [...(await loadAgents(root)), ...DEFAULT_AGENTS].find((agent) => agent.slug === slug);

  return found ? refusalOf(found, reach) : null;
}
