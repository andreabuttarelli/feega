import type { ChatRow } from '../messages';

export type OpenChat = { chat: string | null | undefined; front: () => void; drop?: () => void };
type Source = () => OpenChat[];

let sources = $state.raw<Source[]>([]);

const all = () => sources.flatMap((source) => source());
const holderOf = (chat: string) => all().find((one) => one.chat === chat);
const taken = (chat: string, here: string | null): boolean => chat !== here && holderOf(chat) !== undefined;

export const openChats = {
  hold(source: Source): () => void {
    sources = [...sources, source];

    return () => {
      sources = sources.filter((one) => one !== source);
    };
  },
  scene: (): string[] => [...new Set(all().flatMap((one) => (one.chat ? [one.chat] : [])))].sort(),
  taken,
  removable: (chat: string): boolean => all().some((one) => one.chat === chat && one.drop !== undefined),
  drop(chat: string): void {
    all().filter((one) => one.chat === chat).forEach((one) => one.drop?.());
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
