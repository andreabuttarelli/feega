import { chatFiles } from '../../../inspect/src/host/chats/chat-files';
import { ItemKind, type Item } from '../../../inspect/src/host/ai/transcript';

export type ThreadLine = { from: 'you' | 'feego'; text: string };

export type FirstChat = { chat: string | null; items: Item[]; draft: string; agent: string | null; scroll: number | null };

const FALLBACK_AGENT = 'claude';
const TITLE_CHARS = 60;

export const itemsOf = (lines: ThreadLine[]): Item[] => lines.map((line) => (line.from === 'you' ? { kind: ItemKind.User, text: line.text, context: null } : { kind: ItemKind.Agent, text: line.text }));

export const firstChatOf = async (root: string, lines: ThreadLine[], agent: string | null, now: number): Promise<FirstChat | null> => {
  const first = lines.find((line) => line.from === 'you');
  if (!first) {
    return null;
  }
  const id = `start-${now.toString(36)}`;
  const items = itemsOf(lines);
  await chatFiles(root).save({ id, agent: agent ?? FALLBACK_AGENT, slug: null, title: first.text.slice(0, TITLE_CHARS), createdAt: now, updatedAt: now }, items);

  return { chat: id, items, draft: '', agent: agent ?? FALLBACK_AGENT, scroll: null };
};
