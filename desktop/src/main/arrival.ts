import { basename } from 'node:path';
import { QUICK_ASK_SLUG } from '../../../inspect/src/agents/agent-def';
import { chatFiles } from '../../../inspect/src/host/chats/chat-files';
import { storedAt } from '../../../inspect/src/host/node-platform';
import { Stored } from '../../../inspect/src/host/platform';
import type { Arrival, Line, StagePicture } from '../../../inspect/src/webview/home/home-bridge';
import { draftOf, workOf } from '../../../inspect/src/webview/home/work-memory';
import { firstChatOf, type FirstChat } from './first-chat';

export type ArrivalAsk = { dir: string; root: string; lines: Line[]; agent: string | null; env: NodeJS.ProcessEnv; now: number; stage: StagePicture | null };

const lastChatOf = async (root: string, wanted: string | null) => {
  const files = chatFiles(root);
  const rows = Object.values(await files.index()).filter((row) => !row.archived && (row.slug === null || row.slug === QUICK_ASK_SLUG));
  const row = rows.find((one) => one.id === wanted) ?? rows.sort((a, b) => b.updatedAt - a.updatedAt)[0];

  return row ? { row, items: await files.read(row.id) } : null;
};

export async function arrivalOf({ dir, root, lines, agent, env, now, stage }: ArrivalAsk): Promise<Arrival> {
  const work = storedAt(root, env)[Stored.Work];
  const seen = { dir, name: basename(root), work: work ?? null, stage };
  const brought = await firstChatOf(root, lines, agent, now).catch(() => null);
  if (brought) {
    return { ...seen, first: brought };
  }

  const memory = workOf(work);
  const last = await lastChatOf(root, memory?.chat ?? null).catch(() => null);
  const first: FirstChat = { chat: last?.row.id ?? null, items: last?.items ?? [], draft: draftOf(memory, last?.row.id ?? null), agent: last?.row.agent ?? null, scroll: memory?.scroll ?? null };

  return { ...seen, first };
}
