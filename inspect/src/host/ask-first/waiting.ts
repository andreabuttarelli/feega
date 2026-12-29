import { ItemKind, type Item } from '../ai/transcript';

const ASKS = /\?|\bok\b/i;

export function lastAgentText(items: readonly Item[]): string | null {
  const last = items.findLast((item) => item.kind === ItemKind.Agent);

  return last?.kind === ItemKind.Agent ? last.text : null;
}

export function awaitsAnswer(items: readonly Item[]): boolean {
  const from = items.findLastIndex((item) => item.kind === ItemKind.User);
  if (from === -1) {
    return false;
  }

  return items.slice(from).some((item) => item.kind === ItemKind.Agent && ASKS.test(item.text));
}
