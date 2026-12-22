import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { CardKind, Hush } from '../../../../packages/swipe-model/src';

export const SWIPES_FILE = join('.feega', 'swipes.json');

export type SwipeState = { dismissed: string[]; hush: Hush };

const EMPTY: SwipeState = { dismissed: [], hush: { agents: [], kinds: [] } };

const without = <T>(items: T[], gone: T[]): T[] => items.filter((item) => !gone.includes(item));

const joined = <T>(items: T[], more: T[]): T[] => [...items, ...without(more, items)];

export function swipeStore(root: () => string) {
  const file = () => join(root(), SWIPES_FILE);

  async function load(): Promise<SwipeState> {
    const text = await readFile(file(), 'utf8').catch(() => null);
    if (text === null) {
      return EMPTY;
    }
    try {
      const raw = JSON.parse(text) as Partial<SwipeState>;

      return { dismissed: raw.dismissed ?? [], hush: { agents: raw.hush?.agents ?? [], kinds: raw.hush?.kinds ?? [] } };
    } catch {
      return EMPTY;
    }
  }

  async function change(edit: (state: SwipeState) => SwipeState): Promise<void> {
    await mkdir(dirname(file()), { recursive: true });
    await writeFile(file(), `${JSON.stringify(edit(await load()), null, 2)}\n`);
  }

  return {
    load,
    dismiss: (ids: string[]) => change((s) => ({ ...s, dismissed: joined(s.dismissed, ids) })),
    restore: (ids: string[]) => change((s) => ({ ...s, dismissed: without(s.dismissed, ids) })),
    hushAgent: (agent: string) => change((s) => ({ ...s, hush: { ...s.hush, agents: joined(s.hush.agents, [agent]) } })),
    unhushAgent: (agent: string) => change((s) => ({ ...s, hush: { ...s.hush, agents: without(s.hush.agents, [agent]) } })),
    hushKind: (kind: CardKind) => change((s) => ({ ...s, hush: { ...s.hush, kinds: joined(s.hush.kinds, [kind]) } })),
    unhushKind: (kind: CardKind) => change((s) => ({ ...s, hush: { ...s.hush, kinds: without(s.hush.kinds, [kind]) } }))
  };
}

export type SwipeStore = ReturnType<typeof swipeStore>;
