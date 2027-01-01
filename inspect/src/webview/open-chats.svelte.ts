import type { ChatRow } from '../messages';

export type OpenChat = { chat: string | null | undefined; front: () => void };
type Source = () => OpenChat[];

let sources = $state.raw<Source[]>([]);

const all = () => sources.flatMap((source) => source());
const holderOf = (chat: string) => all().find((one) => one.chat === chat);
const scene = (): string[] => [...new Set(all().flatMap((one) => (one.chat ? [one.chat] : [])))].sort();

const taken = (chat: string, here: string | null): boolean => chat !== here && holderOf(chat) !== undefined;

export const openChats = {
  hold(source: Source): () => void {
    sources = [...sources, source];

    return () => (sources = sources.filter((one) => one !== source));
  },
  scene,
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
