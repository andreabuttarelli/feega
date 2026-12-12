import type { KeyCache } from './read';

type Secrets = { get: (key: string) => PromiseLike<string | undefined>; store: (key: string, value: string) => PromiseLike<void>; delete: (key: string) => PromiseLike<void> };

const PREFIX = 'feega.browserKey.';

export const secretKeys = (secrets: Secrets): KeyCache => ({
  get: async (service) => (await secrets.get(PREFIX + service)) ?? null,
  set: async (service, key) => secrets.store(PREFIX + service, key),
  drop: async (service) => secrets.delete(PREFIX + service)
});
