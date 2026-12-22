export function arrivedItem(before: string[] | null, after: string[]): string | null {
  if (before === null) {
    return null;
  }
  const known = new Set(before);

  return after.filter((id) => !known.has(id)).at(-1) ?? null;
}
