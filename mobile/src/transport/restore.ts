export const OWNER_KEY = 'feega.accountOwner';

export type RestorePorts<Saved> = {
  store: { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void> };
  bootUser: string | null;
  live: boolean;
  saved: () => Promise<Saved[]>;
  discard: (gone: Saved[]) => Promise<void>;
  isLan: (connection: Saved) => boolean;
  isProject: (connection: Saved) => boolean;
  hold: (connection: Saved) => Promise<void>;
  reach: (connection: Saved) => Promise<unknown>;
  retry: (connection: Saved) => void;
};

export async function restoreSaved<Saved>(user: string, { store, bootUser, live, saved, discard, isLan, isProject, hold, reach, retry }: RestorePorts<Saved>): Promise<boolean> {
  const kept = await store.get(OWNER_KEY);
  const ofAccount = (await saved()).filter((connection) => !isLan(connection));
  const owner = kept ?? bootUser;
  if (owner !== user && (kept !== null || ofAccount.length > 0)) {
    await discard(ofAccount);
    await store.set(OWNER_KEY, user);

    return false;
  }

  await store.set(OWNER_KEY, user);
  await Promise.allSettled(ofAccount.map(hold));
  if (!live) {
    return false;
  }

  const computers = ofAccount.filter((connection) => !isProject(connection));
  const reached = await Promise.all(computers.map((connection) => reach(connection).then(() => true, () => (retry(connection), false))));

  return reached.includes(true);
}
