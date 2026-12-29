export const IDLE_CLOSE_MS = 10 * 60_000;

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
