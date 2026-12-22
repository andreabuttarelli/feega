import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS_DIR, Team } from '../agents/agent-def';

export type TeamChoice = { saved: Team | undefined; known: () => boolean };

const CHATS_DIR = '.feega/chats';
const TRANSCRIPT = '.jsonl';

function hasChats(root: string): boolean {
  try {
    return readdirSync(join(root, CHATS_DIR)).some((name) => name.endsWith(TRANSCRIPT));
  } catch {
    return false;
  }
}

export const usesAgents = (root: string, chats: unknown): boolean => existsSync(join(root, AGENTS_DIR)) || (Array.isArray(chats) && chats.length > 0) || hasChats(root);

export const teamOf = ({ saved, known }: TeamChoice): Team => saved ?? (known() ? Team.Classic : Team.Solo);
