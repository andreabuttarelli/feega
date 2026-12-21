type Op = { at: (string | number)[]; set: unknown };
type Reply = { type: string; tree?: unknown; ops?: Op[] };

function replaced(value: any, at: (string | number)[], set: unknown): unknown {
  if (at.length === 0) {
    return set;
  }
  const [key, ...rest] = at;
  const copy = Array.isArray(value) ? [...value] : { ...value };
  copy[key] = replaced(value[key], rest, set);

  return copy;
}

const next = (tree: unknown, reply: Reply): unknown => {
  if (reply.type === 'feega:tree:result') {
    return reply.tree;
  }

  return reply.type === 'feega:tree:patch' ? reply.ops!.reduce((now, op) => replaced(now, op.at, op.set), tree) : tree;
};

export const latestTree = (replies: Reply[]): unknown => replies.reduce(next, undefined as unknown);
