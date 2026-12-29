import { EntryKind, TreeDepth, type TreeEntry } from '$lib/server/mcp/ports';
import { BoardsRefusal, type BoardSummary, type Shot } from '$lib/web-boards/types';
import { parseComponent } from '../../../../packages/boards/src/component';
import { IMAGE_MIME, parseLink } from '../../../../packages/boards/src/kinds';
import { BOARDS_DIR, ItemKind, LAYOUT_FILE, isSafeId, parseLayout, type Board, type Item, type Layout, type Placement } from '../../../../packages/boards/src/model';
import { PICTURED_KINDS, PICTURES_DIR, pictureFileOf, stampOfFile } from '../../../../packages/boards/src/saved-picture';
import { stampFor } from '../../../../packages/boards/src/saved-picture-store';
import { LIMITS } from './limits';
import { BoardsRefused } from './refused';
import type { RepoFiles } from './repo-files';

const PICTURE_MIME = 'image/webp';
const LOCAL_IMAGE_MARK = /!+(?=\[[^\]]*\]\((?!https:\/\/))/g;
const REMOTE = /^https:\/\//i;

type Folder = Map<string, TreeEntry>;

type Loaded = { layout: Layout; folder: Folder };

export type Served = { bytes: Buffer; type: string };

const layoutIn = async (files: RepoFiles, folder: Folder, id: string): Promise<Layout | null> => {
  const entry = folder.get(LAYOUT_FILE);
  if (!entry || entry.size > LIMITS.layoutBytes) {
    return null;
  }
  const layout = parseLayout((await files.blob(entry.sha)).toString('utf8'), id);

  return { ...layout, items: layout.items.slice(0, LIMITS.items) };
};

async function foldersOf(files: RepoFiles): Promise<Map<string, Folder>> {
  const root = await files.folder(BOARDS_DIR);
  const folders = new Map<string, Folder>();
  if (root?.kind !== EntryKind.Folder) {
    return folders;
  }

  for (const entry of await files.tree(root.sha, TreeDepth.All)) {
    const [id, ...rest] = entry.path.split('/');
    if (entry.kind !== EntryKind.File || rest.length === 0 || !isSafeId(id)) {
      continue;
    }
    const folder = folders.get(id) ?? new Map<string, TreeEntry>();
    folders.set(id, folder.set(rest.join('/'), entry));
  }

  return folders;
}

const pictureNames = (folder: Folder, id: string): string[] => [...folder.keys()].filter((path) => path.startsWith(`${PICTURES_DIR}/`) && stampOfFile(path.slice(PICTURES_DIR.length + 1), id) !== null);

const pictureIn = (folder: Folder, item: Placement): TreeEntry | null => (PICTURED_KINDS.has(item.kind) ? (folder.get(pictureNames(folder, item.id)[0] ?? '') ?? null) : null);

export async function listBoards(files: RepoFiles): Promise<BoardSummary[]> {
  const folders = [...(await foldersOf(files))].slice(0, LIMITS.boards);
  const boards = await Promise.all(
    folders.map(async ([id, folder]) => {
      const layout = await layoutIn(files, folder, id);

      return layout && { id, title: layout.title, count: layout.items.length, picture: layout.items.find((item) => pictureIn(folder, item))?.id ?? null };
    })
  );

  return boards.filter((one): one is BoardSummary => one !== null).sort((a, b) => a.title.localeCompare(b.title));
}

async function loadedBoard(files: RepoFiles, id: string): Promise<Loaded> {
  const folder = isSafeId(id) ? (await foldersOf(files)).get(id) : undefined;
  const layout = folder ? await layoutIn(files, folder, id) : null;
  if (!folder || !layout) {
    throw new BoardsRefused(BoardsRefusal.NotFound);
  }

  return { folder, layout };
}

const inertLink = (content: string): string => {
  const link = parseLink(content);

  return link ? JSON.stringify({ ...link, image: REMOTE.test(link.image) ? link.image : '' }) : '';
};

const SHOWN_AS: Partial<Record<ItemKind, (content: string) => string>> = {
  [ItemKind.Link]: inertLink,
  [ItemKind.Doc]: (content) => content.replace(LOCAL_IMAGE_MARK, '')
};

type Contents = { items: Item[]; raw: Map<string, string>; tooLarge: string[] };

async function contentsOf(files: RepoFiles, { folder, layout }: Loaded, imageUrl: (item: string) => string): Promise<Contents> {
  const made: Contents = { items: [], raw: new Map(), tooLarge: [] };
  let spent = 0;
  for (const placed of layout.items) {
    const entry = folder.get(placed.source);
    const isImage = placed.kind === ItemKind.Image;
    const limit = isImage ? LIMITS.fileBytes : Math.min(LIMITS.textBytes, LIMITS.boardTextBytes - spent);
    if (!entry || entry.size > limit) {
      entry && made.tooLarge.push(placed.id);
      made.items.push({ ...placed, content: '' });
      continue;
    }
    if (isImage) {
      made.items.push({ ...placed, content: imageUrl(placed.id) });
      continue;
    }
    spent += entry.size;
    const text = (await files.blob(entry.sha)).toString('utf8');
    made.raw.set(placed.id, text);
    made.items.push({ ...placed, content: SHOWN_AS[placed.kind]?.(text) ?? text });
  }

  return made;
}

function makeSourceReader(files: RepoFiles): (item: Item) => Promise<string | null> {
  const cache = new Map<string, string | null>();
  let spent = 0;

  return async (item: Item): Promise<string | null> => {
    const spec = item.kind === ItemKind.Component ? parseComponent(item.content) : null;
    if (!spec) {
      return '';
    }
    if (cache.has(spec.file)) {
      return cache.get(spec.file) ?? null;
    }
    if (spent >= LIMITS.sourceBytes) {
      return null;
    }
    const entry = await files.file(spec.file);
    if (!entry) {
      cache.set(spec.file, '');

      return '';
    }
    if (entry.size > LIMITS.textBytes || spent + entry.size > LIMITS.sourceBytes) {
      cache.set(spec.file, null);

      return null;
    }
    spent += entry.size;
    const text = (await files.blob(entry.sha)).toString('utf8');
    cache.set(spec.file, text);

    return text;
  };
}

async function shotsOf(files: RepoFiles, folder: Folder, { items, raw }: Contents, url: (item: string) => string): Promise<Record<string, Shot>> {
  const sourceOf = makeSourceReader(files);
  const shots: [string, Shot][] = [];
  for (const item of items) {
    if (!PICTURED_KINDS.has(item.kind)) {
      continue;
    }
    const original = { ...item, content: raw.get(item.id) ?? '' };
    const source = await sourceOf(original);
    const current = source === null ? '' : `${PICTURES_DIR}/${pictureFileOf(item.id, stampFor(original, source))}`;
    const isCurrent = source !== null && folder.has(current);
    const found = isCurrent || pictureIn(folder, item) !== null;
    shots.push([item.id, { picture: found ? url(item.id) : null, older: found && !isCurrent }]);
  }

  return Object.fromEntries(shots);
}

export async function openBoard(files: RepoFiles, id: string, url: (item: string) => string): Promise<{ board: Board; shots: Record<string, Shot>; tooLarge: string[] }> {
  const loaded = await loadedBoard(files, id);
  const contents = await contentsOf(files, loaded, url);

  return { board: { id, title: loaded.layout.title, items: contents.items }, shots: await shotsOf(files, loaded.folder, contents, url), tooLarge: contents.tooLarge };
}

export async function boardFile(files: RepoFiles, id: string, itemId: string): Promise<Served> {
  const { folder, layout } = await loadedBoard(files, id);
  const item = layout.items.find((one) => one.id === itemId);
  const image = item?.kind === ItemKind.Image ? IMAGE_MIME[item.source.split('.').pop()!] : undefined;
  const entry = item && (image ? folder.get(item.source) : pictureIn(folder, item));
  if (!entry) {
    throw new BoardsRefused(BoardsRefusal.NotFound);
  }
  if (entry.size > LIMITS.fileBytes) {
    throw new BoardsRefused(BoardsRefusal.TooLarge);
  }

  return { bytes: await files.blob(entry.sha), type: image ?? PICTURE_MIME };
}

export async function frameFiles(files: RepoFiles, id: string): Promise<string[]> {
  const { layout } = await loadedBoard(files, id);

  return layout.items.filter((item) => item.kind === ItemKind.Frame).map((item) => `${BOARDS_DIR}/${id}/${item.source}`);
}
