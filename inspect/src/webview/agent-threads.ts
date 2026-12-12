import type { AgentDef } from '../agents/agent-def';
import type { ChatRow } from '../messages';
import { agoOf } from './ai-view';
import type { PastRun } from './swarm-runs';

export enum ThreadKind {
  Chat = 'chat',
  Test = 'test'
}

export type ThreadRow = { id: string; provider: string; kind: ThreadKind; title: string; preview: string; ago: string; running: boolean; seed: string; at: number };

export type OpenChat = { chat: string; last: string } | null;

const UNTITLED = 'New chat';
const TEST_PROVIDER = 'feega';
const TEST_ID_PREFIX = 'test:';

export const testIdOf = (run: PastRun): string => `${TEST_ID_PREFIX}${run.at}`;

const chatRow = (chat: ChatRow, now: number, open: OpenChat): ThreadRow => ({
  id: chat.id,
  provider: chat.agent,
  kind: ThreadKind.Chat,
  title: chat.title || UNTITLED,
  preview: open?.chat === chat.id ? open.last : chat.agent,
  ago: agoOf(now, chat.updatedAt),
  running: chat.running,
  seed: chat.id,
  at: chat.updatedAt
});

const testRow = (run: PastRun, now: number): ThreadRow => ({
  id: testIdOf(run),
  provider: TEST_PROVIDER,
  kind: ThreadKind.Test,
  title: `Test with ${run.names.join(', ')}`,
  preview: `${run.yes} of ${run.total} would buy`,
  ago: agoOf(now, run.at),
  running: false,
  seed: testIdOf(run),
  at: run.at
});

export const threadsOf = (chats: ChatRow[], runs: PastRun[], now: number, open: OpenChat): ThreadRow[] =>
  [...chats.map((chat) => chatRow(chat, now, open)), ...runs.map((run) => testRow(run, now))].sort((a, b) => b.at - a.at);

export const filterThreads = (rows: ThreadRow[], query: string): ThreadRow[] => {
  const needle = query.trim().toLowerCase();

  return needle ? rows.filter((row) => row.title.toLowerCase().includes(needle)) : rows;
};

export type AgentRow = { slug: string; name: string; role: string; provider: string; preview: string; ago: string; running: boolean; chats: ChatRow[] };

export const agentRows = (defs: AgentDef[], chats: ChatRow[], now: number): AgentRow[] =>
  defs.map((def) => {
    const own = chats.filter((chat) => chat.slug === def.slug).sort((a, b) => b.updatedAt - a.updatedAt);

    return { slug: def.slug, name: def.name, role: def.role, provider: def.provider, preview: own[0]?.title || def.role, ago: own[0] ? agoOf(now, own[0].updatedAt) : '', running: own.some((chat) => chat.running), chats: own };
  });

export const filterAgents = (rows: AgentRow[], query: string): AgentRow[] => {
  const needle = query.trim().toLowerCase();

  return needle ? rows.filter((row) => `${row.name} ${row.role}`.toLowerCase().includes(needle)) : rows;
};

export const loose = (chats: ChatRow[]): ChatRow[] => chats.filter((chat) => !chat.slug);
