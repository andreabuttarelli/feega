import { randomUUID } from 'node:crypto';
import { keptScene } from '../../../inspect/src/host/peer/kept';
import { ChatRailOp, applyChatRail, emptyRail, railChangeOf, railOfScenes, type ChatRail } from '../../../inspect/src/webview/chat-groups';
import { emptySynced, merged, railOf, sameSynced, stamped, type SyncedRail } from '../../../inspect/src/webview/rail-sync';

export type RailStore = {
  get: () => { chatRail: ChatRail | null; syncedRail?: SyncedRail | null };
  setChatRail: (rail: ChatRail) => void;
  setSyncedRail?: (rail: SyncedRail | null) => void;
  setRail?: (rail: ChatRail, synced: SyncedRail) => void;
};

export const newGroupId = (): string => randomUUID();

type SeededStore = RailStore & { get: () => { recents: { dir: string }[] } };

const saveRail = (store: RailStore, rail: ChatRail, synced: SyncedRail): void => {
  if (store.setRail) {
    store.setRail(rail, synced);
    return;
  }
  store.setChatRail(rail);
  store.setSyncedRail?.(synced);
};

const oldSynced = (chatRail: ChatRail | null): SyncedRail => {
  if (!chatRail) {
    return emptySynced();
  }

  return stamped(null, chatRail, 0);
};

export function seedRail(store: SeededStore, env: NodeJS.ProcessEnv): void {
  const { chatRail, recents } = store.get();
  if (chatRail) {
    return;
  }
  const rail = railOfScenes(recents.map(({ dir }) => keptScene(dir, env)), newGroupId);
  saveRail(store, rail, stamped(null, rail, Date.now()));
}

export const railDesk = (store: RailStore, changed: (synced: SyncedRail) => void, newId: () => string = newGroupId, now: () => number = Date.now) => {
  const synced = (): SyncedRail => store.get().syncedRail ?? oldSynced(store.get().chatRail);

  const commit = (next: ChatRail): void => {
    const stampedRail = stamped(synced(), next, now());
    saveRail(store, next, stampedRail);
    changed(stampedRail);
  };

  return {
    rail: (): ChatRail => store.get().chatRail ?? emptyRail(),
    synced,
    act: (said: string): boolean => {
      const change = railChangeOf(said);
      if (!change) {
        return false;
      }
      const next = applyChatRail(store.get().chatRail, change, newId);
      if (!next) {
        return false;
      }
      commit(next);

      return true;
    },
    forget: (chats: string[]): boolean => {
      const next = applyChatRail(store.get().chatRail, { op: ChatRailOp.Forget, chats }, newId);
      if (!next) {
        return false;
      }
      commit(next);

      return true;
    },
    merge: (incoming: SyncedRail): boolean => {
      const current = synced();
      const next = merged(current, incoming);
      if (sameSynced(current, next)) {
        return false;
      }
      saveRail(store, railOf(next), next);

      return true;
    }
  };
};
