import type { LayerNode } from '../messages';

export type TreeOp = { at: (string | number)[]; set: unknown };

type Branch = Record<string | number, unknown>;

function replaced(value: unknown, at: (string | number)[], set: unknown): unknown {
  if (at.length === 0) {
    return set;
  }
  const [key, ...rest] = at;
  const copy = Array.isArray(value) ? [...value] : { ...(value as Branch) };
  (copy as Branch)[key] = replaced((value as Branch)[key], rest, set);

  return copy;
}

export class TreeFollower {
  private tree: LayerNode[] | null = null;
  private seq = 0;

  full(tree: LayerNode[], seq: number): void {
    this.tree = tree;
    this.seq = seq;
  }

  patch(ops: TreeOp[], seq: number): LayerNode[] | null {
    if (!this.tree || seq !== this.seq + 1) {
      return null;
    }
    this.tree = ops.reduce((tree, op) => replaced(tree, op.at, op.set), this.tree as unknown) as LayerNode[];
    this.seq = seq;

    return this.tree;
  }
}
