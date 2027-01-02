import { randomUUID } from 'node:crypto';
import { keptScene } from '../../../inspect/src/host/peer/kept';
import { ChatRailOp, applyChatRail, emptyRail, railChangeOf, railOfScenes, type ChatRail } from '../../../inspect/src/webview/chat-groups';

export type RailStore = {
  get: () => { chatRail: ChatRail | null };
  setChatRail: (rail: ChatRail) => void;
};

export const newGroupId = (): string => randomUUID();

type SeededStore = RailStore & { get: () => { recents: { dir: string }[] } };

export function seedRail(store: SeededStore, env: NodeJS.ProcessEnv): void {
  const { chatRail, recents } = store.get();
  if (chatRail) {
    return;
  }

  store.setChatRail(railOfScenes(recents.map(({ dir }) => keptScene(dir, env)), newGroupId));
}

export const railDesk = (store: RailStore, changed: () => void, newId: () => string = newGroupId) => ({
  rail: (): ChatRail => store.get().chatRail ?? emptyRail(),
  act: (said: string): boolean => {
    const change = railChangeOf(said);
    if (!change) {
      return false;
    }
    const next = applyChatRail(store.get().chatRail, change, newId);
    if (!next) {
      return false;
    }
    store.setChatRail(next);
    changed();

    return true;
  },
  forget: (chats: string[]): boolean => {
    const next = applyChatRail(store.get().chatRail, { op: ChatRailOp.Forget, chats }, newId);
    if (!next) {
      return false;
    }
    store.setChatRail(next);
    changed();

    return true;
  }
});
