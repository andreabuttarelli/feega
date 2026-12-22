import { ItemKind, type Item } from '../transport/types';

const isImported = (item: Item): boolean => 'imported' in item && item.imported === true;

export function foldImported(items: Item[]): Item[] {
  const folded: Item[] = [];

  for (const item of items) {
    const last = folded.at(-1);

    if (!isImported(item)) {
      folded.push(item);
      continue;
    }

    if (last?.kind === ItemKind.Imported) {
      last.items.push(item);
      continue;
    }

    folded.push({ kind: ItemKind.Imported, items: [item] });
  }

  return folded;
}

export const turnsIn = (items: Item[]): number => items.filter((item) => item.kind === ItemKind.User).length;
