export const IDLE_CLOSE_MS = 10 * 60_000;
export const BEHIND_LIMIT = 3;

const SETTLING_MS = 15_000;

export type Behind = { id: string; quiet: boolean; used: number };

export const roomFor = (open: Behind[], now: number): string[] | null => {
  if (open.length < BEHIND_LIMIT) {
    return [];
  }
  const idlest = open.filter((each) => each.quiet && now - each.used >= SETTLING_MS).sort((a, b) => a.used - b.used)[0];

  return idlest ? [idlest.id] : null;
};

export function idleWatch(limit = IDLE_CLOSE_MS) {
  const since = new Map<string, number>();

  return (now: number, behind: { id: string; quiet: boolean }[]): string[] => {
    const quiet = new Set(behind.filter((tab) => tab.quiet).map((tab) => tab.id));
    [...since.keys()].filter((id) => !quiet.has(id)).forEach((id) => since.delete(id));

    return [...quiet].filter((id) => {
      const from = since.get(id) ?? now;
      since.set(id, from);

      return now - from >= limit;
    });
  };
}
