export const WAITING_GRACE_MS = 10 * 60 * 1000;

export type Turning = { id: string; running: boolean; waiting: boolean };

export type TurnCounter = (chats: Turning[]) => number;

export const turnCounter = (now: () => number): TurnCounter => {
  const waitingSince = new Map<string, number>();

  return (chats) => {
    const at = now();
    const ids = new Set(chats.filter((chat) => chat.running && chat.waiting).map((chat) => chat.id));
    [...waitingSince.keys()].filter((id) => !ids.has(id)).forEach((id) => waitingSince.delete(id));
    ids.forEach((id) => waitingSince.has(id) || waitingSince.set(id, at));

    return chats.filter((chat) => chat.running && at - (waitingSince.get(chat.id) ?? at) < WAITING_GRACE_MS).length;
  };
};
