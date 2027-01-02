export const LINES_KEPT = 50;

export type LogStore = { read: () => Promise<string | null>; write: (text: string) => Promise<void> };

export function linkLog(store: LogStore | null, now: () => number = Date.now) {
  let lines: string[] = [];
  let held = store;

  const keep = (next: string[]) => {
    lines = next.slice(-LINES_KEPT);
    void held?.write(lines.join('\n')).catch(() => undefined);
  };

  const restore = async () => {
    const saved = await held?.read().catch(() => null);
    saved && keep([...saved.split('\n'), ...lines]);
  };

  return {
    note: (event: string, why = '') => keep([...lines, [new Date(now()).toISOString(), event, why].filter(Boolean).join(' ')]),
    lines: (): string[] => lines,
    restore,
    keepIn: (next: LogStore) => {
      held = next;

      return restore();
    }
  };
}

export const phoneLink = linkLog(null);
