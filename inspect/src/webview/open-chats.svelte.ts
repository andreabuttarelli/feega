import type { ChatRow } from '../messages';

export type OpenChat = { chat: string | null | undefined; front: () => void };
type Source = () => OpenChat[];

let sources = $state.raw<Source[]>([]);

const holderOf = (chat: string) => sources.flatMap((source) => source()).find((one) => one.chat === chat);

const taken = (chat: string, here: string | null): boolean => chat !== here && holderOf(chat) !== undefined;

export const openChats = {
  hold(source: Source): () => void {
    sources = [...sources, source];

    return () => (sources = sources.filter((one) => one !== source));
  },
  taken,
  bring(chat: string, here: string | null): boolean {
    if (!taken(chat, here)) {
      return false;
    }
    holderOf(chat)!.front();

    return true;
  },
  free: (chats: ChatRow[], here: string | null): ChatRow[] => chats.filter((chat) => !taken(chat.id, here))
};
