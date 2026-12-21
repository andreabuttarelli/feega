const isBranch = (value) => value !== null && typeof value === 'object';

const sameKeys = (before, keys) => {
  const existing = Object.keys(before);

  return existing.length === keys.length && keys.every((key) => key in before);
};

export function diffTree(before, after, at = [], ops = []) {
  if (before === after) {
    return ops;
  }
  const comparable = isBranch(before) && isBranch(after) && Array.isArray(before) === Array.isArray(after);
  const keys = comparable ? Object.keys(after) : [];
  const sameShape = comparable && (Array.isArray(after) ? before.length === after.length : sameKeys(before, keys));
  if (!sameShape) {
    ops.push({ at, set: after });

    return ops;
  }
  for (const key of keys) {
    diffTree(before[key], after[key], [...at, Array.isArray(after) ? Number(key) : key], ops);
  }

  return ops;
}
