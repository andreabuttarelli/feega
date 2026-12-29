import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, parse } from 'node:path';
import { parseComponent, type ComponentSpec } from './component';
import { FrameFlavor, flavorOfFile, mismatchOf, supportOf, type FrameSupport } from './frame-flavor';
import { stampedTree, type Reader, type Stamped } from './frame-tree';
import { compilerOf, readHtmlTree, readSvelteTree, readVueTree, type SvelteCompiler, type VueCompiler } from './frame-tree-sfc';
import { IMAGE_MIME, Inner, KINDS, extOfImage, parseLink } from './kinds';
import { pictureSize, sizeAsked } from './picture';
import type { SavedShot } from './saved-picture';
import { forgetPictures, savePicture, savedShots } from './saved-picture-store';
import { markOf, type DirectionMark } from './prototype';
import { unfurl,type Fetch } from './unfurl';
import { BOARDS_DIR, ItemKind, LAYOUT_FILE, MAX_NAME, clearSpot, isSafeId, nextSlot, nextToBox, parseLayout, serializeLayout, slug, type Board, type Box, type Item, type Layout, type Placement } from './model';

export type NewItem = { kind: ItemKind; content: string; id?: string; x?: number; y?: number; w?: number; h?: number; author?: string | null; ext?: string; name?: string; nextTo?: string[]; direction?: DirectionMark };

export type Patch = Partial<Box> & { content?: string; author?: string | null; name?: string; hidden?: boolean; locked?: boolean; base?: string; direction?: Partial<DirectionMark> };

export type Ask =
  | { op: 'list' }
  | { op: 'create'; title: string }
  | { op: 'rename'; board: string; title: string }
  | { op: 'delete'; board: string }
  | { op: 'add'; board: string; item: NewItem }
  | { op: 'update'; board: string; id: string; patch: Patch }
  | { op: 'place'; board: string; boxes: ({ id: string } & Partial<Box>)[] }
  | { op: 'order'; board: string; ids: string[] }
  | { op: 'remove'; board: string; ids: string[] }
  | { op: 'unfurl'; board: string; id: string }
  | { op: 'tree'; board: string; id: string }
  | { op: 'source'; path: string }
  | { op: 'pictures'; board: string }
  | { op: 'picture'; board: string; id: string; stamp: string; webp: string }
  | { op: 'export'; board: string; id: string; scale: number; png: string; downloads?: boolean };

export type Reply = { ok: true; boards?: Board[]; frames?: FrameSupport; board?: Board; item?: Item; file?: string; saved?: string; tree?: Stamped; stamp?: string; conflict?: string; shots?: Record<string, SavedShot>; source?: string | null } | { ok: false; reason: string };

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DATA_URL = /^data:([\w/+.-]+);base64,(.*)$/s;
const UNKNOWN_BOARD = 'This board does not exist';
const UNSAFE = 'Unsafe id';

const namedBy = (name: string | undefined): { name?: string } => {
  const clean = name?.trim().slice(0, MAX_NAME);

  return clean ? { name: clean } : {};
};

const markedBy = (direction: Partial<DirectionMark> | undefined): { direction?: DirectionMark } => {
  const mark = markOf(direction);

  return mark ? { direction: mark } : {};
};

const fail = (reason: string): Reply => ({ ok: false, reason });

const dirOf = (root: string, board: string) => join(root, BOARDS_DIR, board);

const writeAtomic = async (file: string, data: string | Buffer) => {
  const temp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(temp, data);
  await rename(temp, file);
};

const queues = new Map<string, Promise<unknown>>();

const LOCK_RETRY_MS = 10;
const LOCK_STALE_MS = 15_000;
const LOCK_GIVE_UP_MS = 30_000;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function withLock<T>(lock: string, run: () => Promise<T>): Promise<T> {
  await mkdir(join(lock, '..'), { recursive: true });
  const since = Date.now();
  for (;;) {
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
      const age = await stat(lock).then((one) => Date.now() - one.mtimeMs, () => 0);
      if (age > LOCK_STALE_MS || Date.now() - since > LOCK_GIVE_UP_MS) {
        await rm(lock, { recursive: true, force: true });
      }
      await pause(LOCK_RETRY_MS);
    }
  }
  try {
    return await run();
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

const lockOf = (root: string, board: string | null) => join(root, BOARDS_DIR, `${board ?? 'boards'}.lock`);

function serial<T>(key: string, lock: string, run: () => Promise<T>): Promise<T> {
  const guarded = () => withLock(lock, run);
  const next = (queues.get(key) ?? Promise.resolve()).then(guarded, guarded);
  queues.set(key, next.catch(() => undefined));

  return next;
}

async function readLayout(root: string, board: string): Promise<Layout | null> {
  try {
    return parseLayout(await readFile(join(dirOf(root, board), LAYOUT_FILE), 'utf8'), board);
  } catch {
    return null;
  }
}

const saveLayout = (root: string, board: string, layout: Layout) => writeAtomic(join(dirOf(root, board), LAYOUT_FILE), serializeLayout(layout));

function imageBytes(content: string, ext?: string): { bytes: Buffer; ext: string } | null {
  const match = DATA_URL.exec(content);
  if (!match) {
    return null;
  }
  const mimeExt = Object.entries(IMAGE_MIME).find(([, mime]) => mime === match[1])?.[0];
  const chosen = ext && extOfImage(`x.${ext}`) ? ext : mimeExt;
  const bytes = Buffer.from(match[2], 'base64');

  return chosen && bytes.length <= MAX_IMAGE_BYTES ? { bytes, ext: chosen } : null;
}

async function contentOf(root: string, board: string, placed: Placement): Promise<string> {
  try {
    const file = join(dirOf(root, board), placed.source);
    if (placed.kind !== ItemKind.Image) {
      return await readFile(file, 'utf8');
    }
    const ext = placed.source.split('.').pop()!;

    return `data:${IMAGE_MIME[ext] ?? 'image/png'};base64,${(await readFile(file)).toString('base64')}`;
  } catch {
    return '';
  }
}

async function loadBoard(root: string, id: string): Promise<Board | null> {
  const layout = await readLayout(root, id);
  if (!layout) {
    return null;
  }
  const items = await Promise.all(layout.items.map(async (placed) => ({ ...placed, content: await contentOf(root, id, placed) })));

  return { id, title: layout.title, items };
}

async function list(root: string): Promise<Board[]> {
  const entries = await readdir(join(root, BOARDS_DIR), { withFileTypes: true }).catch(() => []);
  const boards = await Promise.all(entries.filter((one) => one.isDirectory() && isSafeId(one.name)).map((one) => loadBoard(root, one.name)));

  return boards.filter((one): one is Board => one !== null).sort((a, b) => a.title.localeCompare(b.title));
}

async function create(root: string, title: string): Promise<Reply> {
  const taken = new Set((await readdir(join(root, BOARDS_DIR)).catch(() => [])) as string[]);
  const id = slug(title, (one) => taken.has(one));
  await saveLayout(root, id, { title: title.trim() || 'Untitled board', items: [] });

  return { ok: true, board: { id, title: title.trim() || 'Untitled board', items: [] } };
}

const supportAt = async (root: string): Promise<FrameSupport> => supportOf(await readFile(join(root, 'package.json'), 'utf8').catch(() => null));

async function frameProblem(root: string, content: string): Promise<{ ext: string; reason: string | null }> {
  const support = await supportAt(root);

  return support.ok ? { ext: support.ext, reason: mismatchOf(support.flavor, content) } : { ext: '', reason: support.reason };
}

const UNTITLED = 'Untitled board';
const UNTITLED_FOLDER = /^untitled-board(-\d+)?$/;

const isNew = (board: string, layout: Layout): boolean => layout.title === UNTITLED && layout.items.length === 0 && UNTITLED_FOLDER.test(board);

async function renamed(root: string, board: string, title: string): Promise<Reply> {
  const layout = await readLayout(root, board);
  if (!layout) {
    return fail(UNKNOWN_BOARD);
  }
  const clean = title.trim() || layout.title;
  if (!isNew(board, layout) || clean === UNTITLED) {
    return edit(root, board, (current) => ({ ...current, title: clean }));
  }
  const taken = new Set((await readdir(join(root, BOARDS_DIR)).catch(() => [])) as string[]);
  taken.delete(board);
  const id = slug(clean, (one) => taken.has(one));
  await rename(dirOf(root, board), dirOf(root, id));
  await saveLayout(root, id, { ...layout, title: clean });

  return { ok: true, board: { id, title: clean, items: [] } };
}

async function add(root: string, board: string, input: NewItem): Promise<Reply> {
  const layout = await readLayout(root, board);
  if (!layout) {
    return fail(UNKNOWN_BOARD);
  }
  const spec = KINDS[input.kind];
  if (!spec || !spec.valid(input.content)) {
    return fail(`Invalid ${input.kind} content`);
  }
  const frame = input.kind === ItemKind.Frame ? await frameProblem(root, input.content) : null;
  if (frame?.reason) {
    return fail(frame.reason);
  }
  const id = input.id ?? `${input.kind}-${Math.random().toString(36).slice(2, 8)}`;
  if (!isSafeId(id) || layout.items.some((one) => one.id === id)) {
    return fail(isSafeId(id) ? 'This item id is taken' : UNSAFE);
  }
  const image = input.kind === ItemKind.Image ? imageBytes(input.content, input.ext) : null;
  if (input.kind === ItemKind.Image && !image) {
    return fail('Image must be a png, jpg, webp, gif or svg data url under 8 MB');
  }
  const size = sizeAsked({ w: input.w, h: input.h }, image ? pictureSize(image.bytes, image.ext) : null, spec.size);
  const neighbours = layout.items.filter((one) => input.nextTo?.includes(one.id));
  if (input.nextTo && neighbours.length === 0) {
    return fail('nextTo names no item of this board');
  }
  const free = neighbours.length ? nextToBox(neighbours, layout.items, size) : nextSlot(layout.items);
  const asked = { x: input.x ?? free.x, y: input.y ?? free.y };
  const slot = clearSpot(layout.items, asked, size);
  const placed: Placement = { id, kind: input.kind, x: slot.x, y: slot.y, ...size, author: input.author ?? null, source: `${id}.${image?.ext ?? frame?.ext ?? spec.ext}`, ...namedBy(input.name), ...markedBy(input.direction) };
  await writeAtomic(join(dirOf(root, board), placed.source), image?.bytes ?? input.content);
  await saveLayout(root, board, { ...layout, items: [...layout.items, placed] });

  return { ok: true, item: { ...placed, content: input.content } };
}

const TEXT_KINDS = [ItemKind.Text, ItemKind.Doc];

const RIVAL_NAME = ' (other version)';

async function otherVersion(root: string, board: string, placed: Placement, base: string, mine: string): Promise<string | null> {
  if (!TEXT_KINDS.includes(placed.kind)) {
    return null;
  }
  const disk = await contentOf(root, board, placed);

  return disk !== base && disk !== mine ? disk : null;
}

async function keepRival(root: string, board: string, layout: Layout, next: Placement, content: string): Promise<Placement> {
  const id = `${next.kind}-${Math.random().toString(36).slice(2, 8)}`;
  const taken = layout.items.some((one) => one.id === id);
  const sibling: Placement = { ...next, id: taken ? `${id}x` : id, x: next.x + next.w + GAP_AFTER, source: `${taken ? `${id}x` : id}.${next.source.split('.').pop()}`, name: `${next.name ?? next.id}${RIVAL_NAME}`.slice(0, MAX_NAME) };
  await writeAtomic(join(dirOf(root, board), sibling.source), content);

  return sibling;
}

const GAP_AFTER = 40;

async function update(root: string, board: string, id: string, patch: Patch): Promise<Reply> {
  const layout = await readLayout(root, board);
  const placed = layout?.items.find((one) => one.id === id);
  if (!layout || !placed) {
    return fail(layout ? 'This item does not exist' : UNKNOWN_BOARD);
  }
  const rival = patch.content !== undefined && patch.base !== undefined ? await otherVersion(root, board, placed, patch.base, patch.content) : null;
  const { name: _old, hidden: _hidden, locked: _locked, ...unnamed } = placed;
  const hidden = patch.hidden === undefined ? placed.hidden : patch.hidden || undefined;
  const locked = patch.locked === undefined ? placed.locked : patch.locked || undefined;
  const name = patch.name === undefined ? placed.name : patch.name.trim().slice(0, MAX_NAME);
  const next: Placement = { ...unnamed, x: patch.x ?? placed.x, y: patch.y ?? placed.y, w: patch.w ?? placed.w, h: patch.h ?? placed.h, author: patch.author === undefined ? placed.author : patch.author, ...(name && { name }), ...(hidden && { hidden: true as const }), ...(locked && { locked: true as const }), ...markedBy({ ...placed.direction, ...patch.direction }) };
  if (patch.content !== undefined) {
    if (!KINDS[placed.kind].valid(patch.content)) {
      return fail(`Invalid ${placed.kind} content`);
    }
    const mismatch = placed.kind === ItemKind.Frame ? mismatchOf(flavorOfFile(placed.source), patch.content) : null;
    if (mismatch) {
      return fail(mismatch);
    }
    const image = placed.kind === ItemKind.Image ? imageBytes(patch.content, placed.source.split('.').pop()) : null;
    if (placed.kind === ItemKind.Image && !image) {
      return fail('Image must keep its format and stay under 8 MB');
    }
    await writeAtomic(join(dirOf(root, board), placed.source), image?.bytes ?? patch.content);
  }
  const sibling = rival && (await keepRival(root, board, layout, next, rival));
  await saveLayout(root, board, { ...layout, items: [...layout.items.map((one) => (one.id === id ? next : one)), ...(sibling ? [sibling] : [])] });

  return { ok: true, item: { ...next, content: patch.content ?? (await contentOf(root, board, next)) }, ...(sibling && { conflict: sibling.id }) };
}

async function edit(root: string, board: string, change: (layout: Layout) => Layout | Promise<Layout>): Promise<Reply> {
  const layout = await readLayout(root, board);
  if (!layout) {
    return fail(UNKNOWN_BOARD);
  }
  await saveLayout(root, board, await change(layout));

  return { ok: true };
}

async function removeItems(root: string, board: string, ids: string[]): Promise<Reply> {
  return edit(root, board, async (layout) => {
    const gone = layout.items.filter((one) => ids.includes(one.id));
    await Promise.all(gone.map((one) => rm(join(dirOf(root, board), one.source), { force: true })));
    await forgetPictures(root, board, gone.map((one) => one.id));

    return { ...layout, items: layout.items.filter((one) => !ids.includes(one.id)) };
  });
}

const orderedBy = (items: Placement[], ids: string[]): Placement[] => [...ids.flatMap((id) => items.filter((one) => one.id === id)), ...items.filter((one) => !ids.includes(one.id))];

const boardOf = (ask: Ask): string | null => ('board' in ask ? ask.board : null);

async function unfurled(root: string, board: string, id: string, fetcher: Fetch): Promise<Reply> {
  const read = await loadBoard(root, board);
  const item = read?.items.find((one) => one.id === id);
  const link = item && parseLink(item.content);
  if (!link) {
    return fail('This item is not a link');
  }

  return update(root, board, id, { content: JSON.stringify(await unfurl(fetcher, link)) });
}

async function componentTree(root: string, spec: ComponentSpec): Promise<Reply> {
  const code = await readFile(join(root, spec.file), 'utf8').catch(() => null);
  if (code === null) {
    return { ok: true, tree: { ok: false, reason: `${spec.file} was not found`, stamp: '' }, stamp: '' };
  }
  const tree = JSX_FILE.test(spec.file) ? stampedTree(code, spec.file, spec.export) : { ok: true as const, rows: [], stamp: createHash('sha1').update(code).digest('hex') };

  return { ok: true, tree, stamp: tree.stamp };
}

const READERS: Partial<Record<FrameFlavor, (root: string) => Reader>> = {
  [FrameFlavor.Svelte]: (root) => (code, file) => readSvelteTree(code, file, compilerOf<SvelteCompiler>(root, 'svelte/compiler')),
  [FrameFlavor.Vue]: (root) => (code, file) => readVueTree(code, file, compilerOf<VueCompiler>(root, 'vue/compiler-sfc')),
  [FrameFlavor.Html]: () => readHtmlTree
};

const readerOf = (root: string, source: string): Reader | undefined => READERS[flavorOfFile(source)]?.(root);

async function innerTree(root: string, board: string, id: string): Promise<Reply> {
  const layout = await readLayout(root, board);
  const placed = layout?.items.find((one) => one.id === id);
  if (!placed) {
    return fail(layout ? 'This item does not exist' : UNKNOWN_BOARD);
  }
  if (KINDS[placed.kind].inner !== Inner.Source) {
    return fail('This item has no inner tree');
  }
  if (placed.kind === ItemKind.Component) {
    const spec = parseComponent(await contentOf(root, board, placed));

    return spec ? componentTree(root, spec) : fail('This component item is not readable');
  }
  const tree = stampedTree(await contentOf(root, board, placed), join(BOARDS_DIR, board, placed.source), '', readerOf(root, placed.source));

  return { ok: true, tree, stamp: tree.stamp };
}

async function pictures(root: string, board: string): Promise<Reply> {
  const read = await loadBoard(root, board);

  return read ? { ok: true, shots: await savedShots(root, board, read.items) } : fail(UNKNOWN_BOARD);
}

async function pictured(root: string, board: string, id: string, stamp: string, webp: string): Promise<Reply> {
  const read = await loadBoard(root, board);
  const item = read?.items.find((one) => one.id === id);
  if (!item) {
    return fail(read ? 'This item does not exist' : UNKNOWN_BOARD);
  }
  await savePicture(root, board, item, stamp, webp);

  return { ok: true };
}

const run = async (root: string, ask: Ask, { fetcher, sources }: Ports): Promise<Reply> => {
  switch (ask.op) {
    case 'list':
      return { ok: true, boards: await list(root), frames: await supportAt(root) };
    case 'create':
      return create(root, ask.title);
    case 'rename':
      return renamed(root, ask.board, ask.title);
    case 'delete':
      await rm(dirOf(root, ask.board), { recursive: true, force: true });

      return { ok: true };
    case 'add':
      return add(root, ask.board, ask.item);
    case 'update':
      return update(root, ask.board, ask.id, ask.patch);
    case 'place':
      return edit(root, ask.board, (layout) => {
        const boxes = new Map(ask.boxes.map((box) => [box.id, pickBox(box)]));

        return { ...layout, items: layout.items.map((one) => ({ ...one, ...boxes.get(one.id) })) };
      });
    case 'order':
      return edit(root, ask.board, (layout) => ({ ...layout, items: orderedBy(layout.items, ask.ids) }));
    case 'remove':
      return removeItems(root, ask.board, ask.ids);
    case 'unfurl':
      return unfurled(root, ask.board, ask.id, fetcher);
    case 'tree':
      return innerTree(root, ask.board, ask.id);
    case 'source':
      return { ok: true, source: await sources(ask.path) };
    case 'pictures':
      return pictures(root, ask.board);
    case 'picture':
      return pictured(root, ask.board, ask.id, ask.stamp, ask.webp);
    case 'export':
      return exported(root, ask.board, ask.id, ask.scale, ask.png, ask.downloads === true);
  }
};

const EXPORTS_DIR = 'exports';

const JSX_FILE = /\.[jt]sx?$/;

const downloadsDir = (): string => process.env.FEEGA_DOWNLOADS ?? join(homedir(), 'Downloads');

const taken = (file: string) => stat(file).then(() => true, () => false);

async function freeName(dir: string, name: string): Promise<string> {
  const { name: stem, ext } = parse(name);
  for (let n = 1; ; n++) {
    const file = join(dir, n === 1 ? name : `${stem}-${n}${ext}`);
    if (!(await taken(file))) {
      return file;
    }
  }
}

async function exported(root: string, board: string, id: string, scale: number, png: string, downloads: boolean): Promise<Reply> {
  const layout = await readLayout(root, board);
  if (!layout?.items.some((one) => one.id === id)) {
    return fail(layout ? 'This item does not exist' : UNKNOWN_BOARD);
  }
  const file = join(BOARDS_DIR, board, EXPORTS_DIR, `${id}@${Math.round(scale)}x.png`);
  const bytes = Buffer.from(png, 'base64');
  await writeAtomic(join(root, file), bytes);
  if (!downloads) {
    return { ok: true, file };
  }
  const saved = await freeName(downloadsDir(), `${id}@${Math.round(scale)}x.png`);
  await writeAtomic(saved, bytes);

  return { ok: true, file, saved };
}

const BOX_FIELDS = ['x', 'y', 'w', 'h'] as const;

const pickBox = (box: Partial<Box>): Partial<Box> => Object.fromEntries(BOX_FIELDS.flatMap((field) => (Number.isFinite(box[field]) ? [[field, box[field]]] : [])));

export type Sources = (path: string) => Promise<string | null>;

type Ports = { fetcher: Fetch; sources: Sources };

const noNetwork: Fetch = () => Promise.reject(new Error('offline'));

const UNLOCKED = new Set<Ask['op']>(['list', 'tree', 'source', 'pictures', 'picture']);

const noSources: Sources = async () => null;

export async function answer(root: string, ask: Ask, fetcher: Fetch = noNetwork, sources: Sources = noSources): Promise<Reply> {
  const ports = { fetcher, sources };
  const board = boardOf(ask);
  if (board !== null && !isSafeId(board)) {
    return fail(UNSAFE);
  }
  if (ask.op === 'add' && ask.item.id !== undefined && !isSafeId(ask.item.id)) {
    return fail(UNSAFE);
  }
  if (UNLOCKED.has(ask.op)) {
    return run(root, ask, ports).catch((error) => fail(error instanceof Error ? error.message : String(error)));
  }

  return serial(`${root}:${board ?? 'boards'}`, lockOf(root, board), () => run(root, ask, ports)).catch((error) => fail(error instanceof Error ? error.message : String(error)));
}
