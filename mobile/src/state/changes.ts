import { ItemKind, ToolState, type Diff, type Item } from '../transport/types';

const merged = (diffs: Diff[]): Diff[] => {
  const byPath = new Map<string, Diff>();
  diffs.forEach((diff) => {
    const first = byPath.get(diff.path);
    byPath.set(diff.path, first ? { ...diff, before: first.before } : diff);
  });

  return [...byPath.values()];
};

export const changesAt = (items: Item[]): Map<number, Diff[]> => {
  const turns = new Map<number, Diff[]>();
  let turn: Diff[] = [];

  items.forEach((item, at) => {
    if (item.kind === ItemKind.User) {
      turn = [];
    }

    if (item.kind === ItemKind.Tool && item.tool.state !== ToolState.Failed) {
      turn.push(...item.tool.diffs);
    }

    const next = items[at + 1];
    const ends = next === undefined || next.kind === ItemKind.User;
    if (ends && turn.length) {
      turns.set(at, merged(turn));
    }
  });

  return turns;
};
