import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { SIGNALS_DIR, ignoreSignals } from '../signals/signal-store';
import type { Offer } from './starters';

export const BOOK_FILE = join(SIGNALS_DIR, 'asks.json');

export type Pending = Offer & { id: string; text: string; tokens: number; askedAt: number; delivered: boolean; open: boolean; chat?: string };

export type Book = { until: Record<string, number>; pending: Pending[] };

export const EMPTY_BOOK: Book = { until: {}, pending: [] };

export type BookStore = { load: () => Promise<Book>; save: (book: Book) => Promise<void> };

export function fileBook(root: () => string): BookStore {
  const pathOf = () => join(root(), BOOK_FILE);

  return {
    load: async () => {
      try {
        const raw = JSON.parse(await readFile(pathOf(), 'utf8')) as Partial<Book>;

        return { until: raw.until ?? {}, pending: raw.pending ?? [] };
      } catch {
        return EMPTY_BOOK;
      }
    },
    save: async (book) => {
      await ignoreSignals(root());
      await mkdir(dirname(pathOf()), { recursive: true });
      await writeFile(pathOf(), `${JSON.stringify(book, null, 2)}\n`);
    }
  };
}
