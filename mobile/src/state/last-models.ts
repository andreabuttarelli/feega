import { persisted } from '../persisted';

const KEY = 'feega.last-models';

type Models = Record<string, string>;

let models: Models = {};
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const publish = (next: Models): void => {
  models = next;
  listeners.forEach((listener) => listener());
};

const load = (): Promise<void> =>
  (loading ??= persisted
    .get(KEY)
    .then((text) => text !== null && publish({ ...(JSON.parse(text) as Models), ...models }))
    .then(() => undefined)
    .catch(() => undefined));

export const lastModels = (): Models => models;

export const watchModels = (listener: () => void): (() => void) => {
  listeners.add(listener);
  void load();

  return () => void listeners.delete(listener);
};

export async function rememberModel(provider: string, model: string): Promise<void> {
  await load();
  if (models[provider] === model) {
    return;
  }

  publish({ ...models, [provider]: model });
  await persisted.set(KEY, JSON.stringify(models)).catch(() => undefined);
}
