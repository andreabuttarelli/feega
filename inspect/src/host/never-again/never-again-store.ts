import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanNeverText, isNeverWhere, neverAgainPrompt, sameNeverText, type NeverEntry, type NeverWhere } from '../../never-again/never-again';
import { writeAtomic } from '../settings-safe/atomic-write';

export const NEVER_AGAIN_FILE = join('.feega', 'never-again.json');

const ID_CHARS = 8;

type Clock = { now?: () => number; newId?: () => string };

const isEntry = (value: unknown): value is NeverEntry => {
  const row = value as Partial<NeverEntry> | null;

  return typeof row === 'object' && row !== null && typeof row.id === 'string' && row.id !== '' && typeof row.text === 'string' && row.text.trim() !== '' && typeof row.at === 'number' && Number.isFinite(row.at) && isNeverWhere(row.where);
};

export function neverAgainStore(root: () => string, { now = Date.now, newId = () => randomUUID().slice(0, ID_CHARS) }: Clock = {}) {
  const file = () => join(root(), NEVER_AGAIN_FILE);
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work);
    queue = run.catch(() => undefined);

    return run;
  };

  async function load(): Promise<NeverEntry[]> {
    const text = await readFile(file(), 'utf8').catch(() => null);
    if (text === null) {
      return [];
    }
    try {
      const raw = JSON.parse(text) as unknown;

      return Array.isArray(raw) ? raw.filter(isEntry) : [];
    } catch {
      return [];
    }
  }

  async function save(entries: NeverEntry[]): Promise<void> {
    await writeAtomic(file(), `${JSON.stringify(entries, null, 2)}\n`);
  }

  const add = ({ text, where }: { text: string; where: NeverWhere }): Promise<NeverEntry | null> =>
    serial(async () => {
      const cleaned = cleanNeverText(text);
      if (cleaned === null) {
        return null;
      }

      const current = await load();
      const existing = current.find((entry) => sameNeverText(entry.text, cleaned));
      if (existing) {
        return existing;
      }

      const entry: NeverEntry = { id: newId(), text: cleaned, at: now(), where };
      await save([...current, entry]);

      return entry;
    });

  const remove = (id: string): Promise<NeverEntry[]> =>
    serial(async () => {
      const current = await load();
      const next = current.filter((entry) => entry.id !== id);
      if (next.length !== current.length) {
        await save(next);
      }

      return next;
    });

  const prompt = async (): Promise<string | null> => neverAgainPrompt(await load());

  return { load, add, remove, prompt };
}

export type NeverAgainStore = ReturnType<typeof neverAgainStore>;
