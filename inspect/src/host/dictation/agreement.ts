const PAIR_LENGTH = 2;
const NOT_SPOKEN = /[^\p{L}\p{M}\p{N}]+/gu;

function pairsOf(text: string): Map<string, number> {
  const letters = [...text.toLowerCase().normalize('NFKC').replace(NOT_SPOKEN, '')];
  const pairs = new Map<string, number>();
  for (let at = 0; at + PAIR_LENGTH <= letters.length; at += 1) {
    const pair = letters.slice(at, at + PAIR_LENGTH).join('');
    pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }

  return pairs;
}

const sizeOf = (pairs: Map<string, number>) => [...pairs.values()].reduce((sum, count) => sum + count, 0);

export function agreementOf(one: string, other: string): number {
  const [left, right] = [pairsOf(one), pairsOf(other)];
  const total = sizeOf(left) + sizeOf(right);
  if (total === 0) {
    return 0;
  }
  const shared = [...left].reduce((sum, [pair, count]) => sum + Math.min(count, right.get(pair) ?? 0), 0);

  return (PAIR_LENGTH * shared) / total;
}
