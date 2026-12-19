import { LimitReset, type CreatedKey, type KeyPatch, type KeyStore, type KeyUsage, type NewKey, type OpenRouterKeys, type StoredKey } from '../ports';

type Held = KeyUsage & { key: string; limitReset: LimitReset };

export type FakeKeys = OpenRouterKeys & {
  held: Map<string, Held>;
  created: NewKey[];
  patched: { hash: string; patch: KeyPatch }[];
  spend(hash: string, usd: number): void;
};

const remainingOf = (limit: number | null, usage: number) => (limit === null ? null : limit - usage);

export function fakeKeys(): FakeKeys {
  const held = new Map<string, Held>();
  const created: NewKey[] = [];
  const patched: { hash: string; patch: KeyPatch }[] = [];

  const view = (entry: Held): KeyUsage => ({ hash: entry.hash, limit: entry.limit, remaining: entry.remaining, usage: entry.usage, disabled: entry.disabled });

  return {
    held,
    created,
    patched,
    spend(hash, usd) {
      const entry = held.get(hash)!;
      entry.usage += usd;
      entry.remaining = remainingOf(entry.limit, entry.usage);
    },
    async create(input): Promise<CreatedKey> {
      created.push(input);
      const hash = `hash-${held.size + 1}`;
      const entry: Held = { hash, key: `sk-or-fake-${held.size + 1}`, limit: input.limit, remaining: input.limit, usage: 0, disabled: false, limitReset: input.limitReset };
      held.set(hash, entry);

      return { ...view(entry), key: entry.key };
    },
    async read(hash) {
      return view(held.get(hash)!);
    },
    async update(hash, patch) {
      patched.push({ hash, patch });
      const entry = held.get(hash)!;
      Object.assign(entry, patch);
      entry.remaining = remainingOf(entry.limit, entry.usage);

      return view(entry);
    }
  };
}

export type FakeStore = KeyStore & { rows: Map<string, StoredKey> };

export function fakeStore(): FakeStore {
  const rows = new Map<string, StoredKey>();

  return {
    rows,
    async find(orgId) {
      return rows.get(orgId) ?? null;
    },
    async save(orgId, stored) {
      rows.set(orgId, stored);
    }
  };
}
