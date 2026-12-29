import type { Sheet } from '$lib/web-boards/edits';
import { Editing, type EditFacts } from '$lib/web-boards/types';
import { BOARDS_DIR, ItemKind, type Board, type Item } from '../../../../packages/boards/src/model';
import type { Asked } from './edit-input';
import { LIMITS } from './limits';
import type { RepoFiles } from './repo-files';

const SHOWN_CHANGED = new Set([ItemKind.Doc, ItemKind.Link]);

async function factOf(files: RepoFiles, board: string, item: Item): Promise<{ id: string; sha: string; raw: string | null } | null> {
  const entry = await files.file(`${BOARDS_DIR}/${board}/${item.source}`);
  if (!entry) {
    return null;
  }
  const raw = SHOWN_CHANGED.has(item.kind) && entry.size <= LIMITS.textBytes ? (await files.blob(entry.sha)).toString('utf8') : null;

  return { id: item.id, sha: entry.sha, raw: raw === item.content ? null : raw };
}

export async function editFactsOf(files: RepoFiles, board: Board, how: Editing.Here | Editing.Off): Promise<EditFacts> {
  const facts = (await Promise.all(board.items.map((item) => factOf(files, board.id, item)))).filter((one) => one !== null);

  return {
    how,
    versions: Object.fromEntries(facts.map(({ id, sha }) => [id, sha])),
    raw: Object.fromEntries(facts.flatMap(({ id, raw }) => (raw === null ? [] : [[id, raw]])))
  };
}

export async function missingContents(sheet: Sheet, { have, contents }: Asked, read: (sha: string) => Promise<Buffer>): Promise<Record<string, string>> {
  const wanted = sheet.items.filter((item) => {
    const version = sheet.versions[item.id];

    return item.kind !== ItemKind.Image && version && have[item.id] !== version && !contents.has(version);
  });
  const textOf = async (id: string): Promise<[string, string][]> => {
    const bytes = await read(sheet.versions[id]);

    return bytes.length > LIMITS.textBytes ? [] : [[id, bytes.toString('utf8')]];
  };

  return Object.fromEntries((await Promise.all(wanted.map((item) => textOf(item.id)))).flat());
}
