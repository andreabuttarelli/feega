import { DesignRefusal } from './types';

const MAX_NODES = 200_000;
const MAX_DEPTH = 128;

export const TOO_BIG_FILE = 'This file is too big for Feega to read. Bring in a smaller page or frame.';

const isNode = (value: unknown): value is object => typeof value === 'object' && value !== null;

export const nestedIn = (value: unknown): unknown[] => (isNode(value) ? Object.values(value).filter(isNode) : []);

export function withinLimits(root: unknown, childrenOf: (node: unknown) => unknown[] = nestedIn): void {
  const waiting: [unknown, number][] = [[root, 0]];
  let seen = 0;

  while (waiting.length) {
    const [node, depth] = waiting.pop()!;
    if (depth > MAX_DEPTH || ++seen > MAX_NODES) {
      throw new DesignRefusal(TOO_BIG_FILE);
    }
    for (const child of childrenOf(node)) {
      waiting.push([child, depth + 1]);
      if (seen + waiting.length > MAX_NODES) {
        throw new DesignRefusal(TOO_BIG_FILE);
      }
    }
  }
}
