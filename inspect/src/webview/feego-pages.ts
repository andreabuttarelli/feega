import type { ChatRow } from '../messages';
import { ConfigCategory, type ConfigView } from '../host/ai/agent-session';

export const SEARCH_FROM_CHATS = 8;
export const MODELS_WAIT_MS = 15_000;
const MODELS_KEY = 'feega.models.';
const DEFAULT_CHAT_TITLE = 'new chat';

const TITLE_REWRITES: [RegExp, string][] = [[/^fixing \d+ problems? on \/$/i, 'fix the error on the home page']];

export function chatTitle(chat: Pick<ChatRow, 'title' | 'last'>): string | null {
  const own = chat.title.trim();
  const title = !own || own.toLowerCase() === DEFAULT_CHAT_TITLE ? (chat.last ?? '').trim() : own;
  if (!title) {
    return null;
  }

  return TITLE_REWRITES.find(([pattern]) => pattern.test(title))?.[1] ?? title;
}

export function menuChats(chats: ChatRow[], query: string): { id: string; title: string; row: ChatRow }[] {
  const needle = query.trim().toLowerCase();

  return chats
    .flatMap((row) => {
      const title = chatTitle(row);

      return title ? [{ id: row.id, title, row }] : [];
    })
    .filter((one) => one.title.toLowerCase().includes(needle));
}

export function rememberModels(agent: string, configs: ConfigView[]) {
  const kept = configs.filter((c) => c.category === ConfigCategory.Model || c.category === ConfigCategory.Effort);
  if (!kept.length) {
    return;
  }
  try {
    localStorage.setItem(MODELS_KEY + agent, JSON.stringify(kept));
  } catch {
    return;
  }
}

export function knownModels(agent: string | null): ConfigView[] {
  if (!agent) {
    return [];
  }
  try {
    return JSON.parse(localStorage.getItem(MODELS_KEY + agent) ?? '[]') as ConfigView[];
  } catch {
    return [];
  }
}

export const PLAIN_MODELS: Record<string, { id: string; name: string }[]> = {
  claude: [
    { id: 'default', name: 'default' },
    { id: 'opus', name: 'opus' },
    { id: 'sonnet', name: 'sonnet' },
    { id: 'haiku', name: 'haiku' }
  ]
};

export const plainModels = (agent: string | null): { id: string; name: string }[] => (agent ? PLAIN_MODELS[agent] ?? [] : []);

export const matchModel = (values: { id: string; name: string }[], plain: string) => values.find((v) => v.id === plain || v.name.toLowerCase().includes(plain) || v.id.toLowerCase().includes(plain));
