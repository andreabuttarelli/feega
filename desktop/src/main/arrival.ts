import { basename } from 'node:path';
import { LEAD } from '../../../inspect/src/agents/agent-def';
import type { ChatRecord } from '../../../inspect/src/host/ai/ai-chat';
import { keepStoredAt, storedAt } from '../../../inspect/src/host/node-platform';
import { Stored } from '../../../inspect/src/host/platform';
import type { Arrival, Line, StagePicture } from '../../../inspect/src/webview/home/home-bridge';
import { draftOf, workOf } from '../../../inspect/src/webview/home/work-memory';
import { recordOf } from './first-chat';

export type ArrivalAsk = { dir: string; root: string; lines: Line[]; agent: string | null; env: NodeJS.ProcessEnv; now: number; stage: StagePicture | null };

const recordsIn = (stored: unknown): ChatRecord[] => (Array.isArray(stored) ? (stored as ChatRecord[]) : []);

const lastOf = (records: ChatRecord[], wanted: string | null): ChatRecord | null => {
  const own = records.filter((record) => (record.slug ?? LEAD.slug) === LEAD.slug);

  return own.find((record) => record.id === wanted) ?? own.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
};

export async function arrivalOf({ dir, root, lines, agent, env, now, stage }: ArrivalAsk): Promise<Arrival> {
  const stored = storedAt(root, env);
  const work = stored[Stored.Work] ?? null;
  const records = recordsIn(stored[Stored.AiChats]);
  const seen = { dir, name: basename(root), work, stage };
  const brought = recordOf(lines, agent, now);
  if (brought) {
    await keepStoredAt(root, env, Stored.AiChats, [brought, ...records]);

    return { ...seen, first: { chat: brought.id, items: brought.items, draft: '', agent: brought.agent, scroll: null } };
  }

  const memory = workOf(work);
  const last = lastOf(records, memory?.chat ?? null);

  return { ...seen, first: { chat: last?.id ?? null, items: last?.items ?? [], draft: draftOf(memory, last?.id ?? null), agent: last?.agent ?? null, scroll: memory?.scroll ?? null } };
}
