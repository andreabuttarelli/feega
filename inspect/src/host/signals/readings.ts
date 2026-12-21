import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from '../settings-safe/atomic-write';
import { SIGNALS_DIR, ignoreSignals } from './signal-store';
import type { Facts } from './signal';

export const READINGS_FILE = join(SIGNALS_DIR, 'readings.json');

export type ReadingField = 'flows' | 'failing' | 'scores' | 'offSystem' | 'untracked';

export type Reading<F extends ReadingField = ReadingField> = { at: number; value: Facts[F] };

export type Readings = { [F in ReadingField]?: Reading<F> };

type Merge<F extends ReadingField> = (kept: Facts[F], next: Facts[F]) => Facts[F];

function byKey<T>(keyOf: (row: T) => string, carry: (kept: T | undefined, next: T) => T = (_kept, next) => next) {
  return (kept: T[], next: T[]): T[] => {
    const rows = new Map(kept.map((row) => [keyOf(row), row]));

    for (const row of next) {
      rows.set(keyOf(row), carry(rows.get(keyOf(row)), row));
    }

    return [...rows.values()];
  };
}

const MERGES: { [F in ReadingField]: Merge<F> } = {
  flows: byKey((row) => row.slug),
  failing: byKey((row) => row.route),
  scores: byKey((row) => row.route, (kept, next) => ({ ...next, before: kept ? kept.now : next.before })),
  offSystem: byKey((row) => row.route),
  untracked: (_kept, next) => next
};

export async function loadReadings(root: string): Promise<Readings> {
  try {
    return JSON.parse(await readFile(join(root, READINGS_FILE), 'utf8')) as Readings;
  } catch {
    return {};
  }
}

export async function recordReading<F extends ReadingField>(root: string, field: F, value: Facts[F], at: number): Promise<void> {
  const readings = await loadReadings(root);
  const kept = readings[field]?.value;
  const merged = kept ? MERGES[field](kept, value) : value;

  await ignoreSignals(root);
  await writeAtomic(join(root, READINGS_FILE), `${JSON.stringify({ ...readings, [field]: { at, value: merged } }, null, 2)}\n`);
}
