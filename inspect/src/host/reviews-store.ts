import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { REVIEWS_FILE, addNote, markMaybeFixed, parseReviews, serializeReviews, type ReviewDraft, type ReviewNote } from '../personas/reviews';
import { watchFeega } from './feega-watch';

export type ReviewPatch = Partial<Pick<ReviewNote, 'text' | 'status' | 'severity'>>;

type Deps = { now?: () => number; newId?: () => string };

export function reviewsStore(root: string, { now = Date.now, newId = randomUUID }: Deps = {}) {
  const file = join(root, REVIEWS_FILE);

  const list = async (): Promise<ReviewNote[]> => parseReviews(await readFile(file, 'utf8').catch(() => ''));

  async function write(notes: ReviewNote[]) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, serializeReviews(notes));
  }

  return {
    list,
    async add(draft: ReviewDraft): Promise<ReviewNote> {
      const notes = addNote(await list(), draft, newId(), now());
      await write(notes);

      return notes[notes.length - 1];
    },
    async update(id: string, patch: ReviewPatch): Promise<ReviewNote | null> {
      const notes = await list();
      const found = notes.find((note) => note.id === id);
      if (!found) {
        return null;
      }
      const next = { ...found, ...patch };
      await write(notes.map((note) => (note.id === id ? next : note)));

      return next;
    },
    async remove(id: string): Promise<void> {
      await write((await list()).filter((note) => note.id !== id));
    },
    async edited(editedFile: string, routesOfFile: string[]): Promise<boolean> {
      const notes = await list();
      const next = markMaybeFixed(notes, editedFile, now(), routesOfFile);
      const changed = next.some((note, at) => note.status !== notes[at].status);
      if (changed) {
        await write(next);
      }

      return changed;
    },
    watch(changed: (notes: ReviewNote[]) => void) {
      return watchFeega((name) => name === REVIEWS_FILE)(root, () => void list().then(changed));
    }
  };
}
