import type { ChangeEntryRow, CheckpointRow } from '../messages';

export type Section = { key: string; checkpoint: CheckpointRow | null; entries: ChangeEntryRow[] };

const HOME_NAME = 'home';

const newestFirst = (a: { at: number }, b: { at: number }) => b.at - a.at;

export function sectionsOf(checkpoints: CheckpointRow[], entries: ChangeEntryRow[]): Section[] {
  const points = [...checkpoints].sort((a, b) => a.at - b.at);
  const lastAt = points.at(-1)?.at ?? -Infinity;
  const pending = entries.filter((entry) => entry.at > lastAt);
  const head: Section[] = pending.length ? [{ key: 'pending', checkpoint: null, entries: pending.sort(newestFirst) }] : [];

  const kept = points.map((checkpoint, at): Section => {
    const from = points[at - 1]?.at ?? -Infinity;

    return { key: checkpoint.ref, checkpoint, entries: entries.filter((entry) => entry.at > from && entry.at <= checkpoint.at).sort(newestFirst) };
  });

  return [...head, ...kept.reverse()];
}

export function pointBefore(points: CheckpointRow[], at: number): CheckpointRow | null {
  const oldestFirst = [...points].sort((a, b) => a.at - b.at);

  return oldestFirst.findLast((point) => point.at <= at) ?? oldestFirst[0] ?? null;
}

const pageName = (route: string): string => route.split('/').filter(Boolean).at(-1)?.replace(/[-_]/g, ' ') ?? HOME_NAME;

const joined = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const printedWho = (who: string): string => (who === 'Feego' ? 'your agent' : who);

export function byLine(entry: ChangeEntryRow): string {
  const pages = joined([...new Set(entry.pages.map(pageName))]);
  const who = printedWho(entry.who);

  return pages ? `${who}, ${pages}` : who;
}
