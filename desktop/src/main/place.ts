import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';

export type PlaceWindow = { key: string; dir: string; ready: boolean };

export type PlaceHost = {
  windows: () => PlaceWindow[];
  send: (key: string, draft: CarriedDraft) => void;
  show: (key: string | null) => void | Promise<void>;
  open: (dir: string) => Promise<boolean>;
  pick: () => Promise<string | null>;
};

const HOME = '';

export function placeService(host: PlaceHost) {
  const held = new Map<string, CarriedDraft>();

  const carry = async (dir: string, draft: CarriedDraft): Promise<boolean> => {
    const open = host.windows().find((one) => one.dir === dir);

    if (open?.ready) {
      host.send(open.key, draft);
      await host.show(open.key);

      return true;
    }

    held.set(dir, draft);

    if (open) {
      await host.show(open.key);

      return true;
    }

    if (dir === HOME) {
      await host.show(null);

      return true;
    }

    const opened = await host.open(dir);

    if (!opened) {
      held.delete(dir);
    }

    return opened;
  };

  const take = (key: string): CarriedDraft | null => {
    const draft = held.get(key) ?? null;

    if (draft) {
      held.delete(key);
    }

    return draft;
  };

  return {
    home: (draft: CarriedDraft) => carry(HOME, draft),
    project: (key: string, draft: CarriedDraft) => {
      const open = host.windows().find((one) => one.key === key || one.dir === key);

      return carry(open?.dir ?? key, draft);
    },
    folder: async (draft: CarriedDraft) => {
      const dir = await host.pick();

      if (!dir) {
        return false;
      }

      return carry(dir, draft);
    },
    take
  };
}
