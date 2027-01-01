import { shownDefName } from './chat-face';
import type { AgentDef } from '../agents/agent-def';
import type { Entered } from '../host/agent-runs/entry';
import type { RunView } from '../host/agent-runs/run-view';
import type { ChatRow } from '../messages';

const FALLBACK_AGENT = 'the agent';

export type SwitchLook = { name: string; seed: string; provider: string };

type Runs = Pick<RunView, 'id' | 'agent' | 'chat'>[];
type Chats = Pick<ChatRow, 'id' | 'slug'>[];
type Defs = Pick<AgentDef, 'slug' | 'name' | 'provider'>[];

export function switchLook(run: string | null, runs: Runs, entered: Entered | null, chats: Chats, defs: Defs): SwitchLook | null {
  const id = run ?? entered?.run ?? null;
  if (id === null) {
    return null;
  }

  const found = runs.find((candidate) => candidate.id === id);
  const slug = chats.find((chat) => chat.id === found?.chat)?.slug;
  const def = defs.find((candidate) => candidate.slug === slug);
  if (def) {
    return { name: shownDefName(def), seed: def.slug, provider: def.provider };
  }

  const name = found?.agent ?? entered?.agent ?? FALLBACK_AGENT;

  return { name, seed: name, provider: name };
}

export function switchMessage(run: string | null, look: SwitchLook | null, entered: Entered | null): string {
  if (run !== null) {
    return `Following ${look?.name ?? FALLBACK_AGENT}…`;
  }

  return entered ? 'Back to your branch…' : 'Switching…';
}
