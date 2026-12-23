const PENDING_KEY = 'feega.phone.pending';
const LAST_KEY = 'feega.phone.last';

export type Computer = { hostId: string; keyPrint: string };

const isComputer = (value: unknown): value is Computer => {
  const found = value as Partial<Computer> | null;

  return typeof found?.hostId === 'string' && typeof found.keyPrint === 'string';
};

const read = (store: Storage | undefined, key: string): Computer | null => {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(key) ?? 'null');

    return isComputer(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const write = (store: Storage | undefined, key: string, value: Computer | null) => {
  try {
    value ? store?.setItem(key, JSON.stringify(value)) : store?.removeItem(key);
  } catch {
    return;
  }
};

const session = () => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage);
const local = () => (typeof localStorage === 'undefined' ? undefined : localStorage);

export const stash = {
  pending: () => read(session(), PENDING_KEY),
  keepPending: (computer: Computer | null) => write(session(), PENDING_KEY, computer),
  last: () => read(local(), LAST_KEY),
  keepLast: (computer: Computer | null) => write(local(), LAST_KEY, computer)
};
