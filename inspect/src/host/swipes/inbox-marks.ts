import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { InboxMark, type InboxMarks } from '../../messages';
import { NOTES_DIR } from './notes';

export const MARKS_FILE = join(NOTES_DIR, 'marks.json');

const KEPT_IDS = 500;
const NONE: InboxMarks = { seen: [], later: [] };

const without = (held: string[], ids: string[]): string[] => held.filter((id) => !ids.includes(id));

const withIds = (held: string[], ids: string[]): string[] => [...without(held, ids), ...ids].slice(-KEPT_IDS);

const EDITS: Record<InboxMark, (marks: InboxMarks, ids: string[]) => InboxMarks> = {
  [InboxMark.Seen]: (marks, ids) => ({ ...marks, seen: withIds(marks.seen, ids) }),
  [InboxMark.Later]: (marks, ids) => ({ ...marks, later: withIds(marks.later, ids) }),
  [InboxMark.Now]: (marks, ids) => ({ ...marks, later: without(marks.later, ids) })
};

export function inboxMarks(root: () => string) {
  let turn: Promise<void> = Promise.resolve();

  async function load(): Promise<InboxMarks> {
    try {
      return { ...NONE, ...(JSON.parse(await readFile(join(root(), MARKS_FILE), 'utf8')) as Partial<InboxMarks>) };
    } catch {
      return NONE;
    }
  }

  async function write(ids: string[], mark: InboxMark): Promise<void> {
    const next = EDITS[mark](await load(), ids);
    await mkdir(join(root(), NOTES_DIR), { recursive: true });
    await writeFile(join(root(), MARKS_FILE), `${JSON.stringify(next, null, 2)}\n`);
  }

  function set(ids: string[], mark: InboxMark): Promise<void> {
    const work = turn.then(() => write(ids, mark));
    turn = work.catch(() => undefined);

    return work;
  }

  return { load, set };
}
