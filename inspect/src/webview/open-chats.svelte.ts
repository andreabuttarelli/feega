import type { ChatRow } from '../messages';

export type OpenChat = { chat: string | null | undefined; front: () => void; drop?: () => void };
type Source = () => OpenChat[];

let sources = $state.raw<Source[]>([]);
let dismissed = $state.raw<string[]>([]);

const raw = () => sources.flatMap((source) => source());
const all = () => raw().filter((one) => !one.chat || !dismissed.includes(one.chat));
const holderOf = (chat: string) => all().find((one) => one.chat === chat);
const scene = (): string[] => [...new Set(all().flatMap((one) => (one.chat ? [one.chat] : [])))].sort();

const take = (chat: string) => {
  if (!dismissed.includes(chat)) {
    dismissed = [...dismissed, chat];
  }
};

const prune = () => {
  const held = new Set(raw().map((one) => one.chat));
  const kept = dismissed.filter((chat) => held.has(chat));
  if (kept.length !== dismissed.length) {
    dismissed = kept;
  }
};

const taken = (chat: string, here: string | null): boolean => chat !== here && holderOf(chat) !== undefined;

export const openChats = {
  hold(source: Source): () => void {
    const before = new Set(raw().map((one) => one.chat));
    sources = [...sources, source];
    const fresh = raw()
      .map((one) => one.chat)
      .filter((chat): chat is string => Boolean(chat) && !before.has(chat));
    if (fresh.length > 0) {
      dismissed = dismissed.filter((chat) => !fresh.includes(chat));
    }

    return () => {
      sources = sources.filter((one) => one !== source);
      prune();
    };
  },
  scene,
  taken,
  off: (chat: string): boolean => dismissed.includes(chat),
  hidden: (): string[] => dismissed,
  drop(chat: string): boolean {
    const held = raw().filter((one) => one.chat === chat);
    held.forEach((one) => one.drop?.());
    if (raw().some((one) => one.chat === chat) || held.length === 0) {
      take(chat);
    }

    return held.length > 0;
  },
  bring(chat: string, here: string | null): boolean {
    if (!taken(chat, here)) {
      return false;
    }
    holderOf(chat)!.front();

    return true;
  },
  free: (chats: ChatRow[], here: string | null): ChatRow[] => chats.filter((chat) => !taken(chat.id, here))
};
