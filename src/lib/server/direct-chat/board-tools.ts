import { randomUUID } from 'node:crypto';
import type { Deps } from '$lib/server/cloud-sandbox/service';
import type { TeamProject } from '$lib/server/cloud/project-access';
import type { Snapshot } from '$lib/server/mcp/ports';
import { listBoards, openBoard } from '$lib/server/web-boards/boards';
import { askedOf, titleOf, type Asked } from '$lib/server/web-boards/edit-input';
import { LIMITS } from '$lib/server/web-boards/limits';
import { BoardsRefused } from '$lib/server/web-boards/refused';
import { repoFiles, type RepoFiles } from '$lib/server/web-boards/repo-files';
import { createBoard, saveBoard, type Saving } from '$lib/server/web-boards/save';
import { shownWork } from '$lib/server/web-boards/shown-work';
import { boardDir, shaOf } from '$lib/server/web-boards/work-files';
import { mayWrite } from '$lib/server/web-boards/write-rate';
import { EditKind, type BoardEdits, type Fields, type ItemEdit } from '$lib/web-boards/edits';
import { BoardsRefusal, boardFileUrl } from '$lib/web-boards/types';
import { blankComponent, serializeComponent, withArea, withVariants, type Variant } from '../../../../packages/boards/src/component';
import { labelOfFlavor, guideOf, supportOf } from '../../../../packages/boards/src/frame-flavor';
import { sizeOfFrameSource } from '../../../../packages/boards/src/frame';
import { IMAGE_MIME, KINDS, extOfImage, linkContent, parseLink } from '../../../../packages/boards/src/kinds';
import { ItemKind, clearSpot, isSafeId, nextSlot, nextToBox, type Item, type Placement } from '../../../../packages/boards/src/model';
import { pictureSize, sizeAsked } from '../../../../packages/boards/src/picture';
import { VIEW_DEVICES, blankView, serializeView } from '../../../../packages/boards/src/view';

export enum BoardAccess {
  Edit = 'edit',
  View = 'view'
}

export type BoardContext = {
  project: TeamProject;
  userId: string;
  access: BoardAccess;
  deps: Deps | null;
  snapshot: () => Promise<Snapshot>;
};

export type ToolDef = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export type ToolResult = {
  content: string;
  isError: boolean;
  changed: boolean;
};

export const BOARD_GUIDE =
  'Boards are free canvases of text, images, links, docs, views and frames, saved as files in .feega/boards/<board>/: board.json lists the items and each item has its own content file. Use these tools instead of writing those files by hand. Items land under the existing ones unless you give x and y or nextTo, the ids of the items the new one sits beside (it lands to their right). A new item never covers an existing one. Positions are in canvas pixels and may be negative. A frame is a fixed-size post, poster or card written in the framework of the project (React .tsx, Svelte .svelte, Vue .vue, or plain .html when there is no app). Content is the whole source file, one root element whose style states its pixel size (React `width: <w>, height: <h>`, Svelte and Vue `width: <w>px; height: <h>px`); the frame takes that size. Style it with the project own tokens and fonts, for example var(--background), var(--foreground), var(--accent), var(--font-display), read from the project stylesheets first. Inline styles are fine, or in React write a <frame>.module.css next to the frame file in the board folder and import it. There are no breakpoints inside a frame. A poster is read at a glance: few words and large type, at least 28px for body text and 64px or more for the headline on a 1080px wide frame, with room around the text. Give each frame a name. When you name an item in your answer, paste the link its add answer gives, [name](feega:element/<board>/<item>), so the person can open it.';

export const BOARD_SYSTEM =
  "You are the person's agent in Feega. Answer directly and briefly in their language. You can list, read, create and change boards with the board tools without starting work. Call start_work only when the request needs the app's code, needs the app running, or needs files, pages or the web beyond boards. Never claim to have done work. " +
  BOARD_GUIDE;

const DEFAULT_AUTHOR = 'Agent';
const MAX_IMAGE_BYTES = LIMITS.fileBytes;
const DATA_URL = /^data:([\w/+.-]+);base64,(.*)$/s;
const REPO = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/;
const WRITE_TOOLS = new Set(['board_create', 'board_add', 'board_update', 'board_remove']);

class ToolError extends Error {}

const kindValues = Object.values(ItemKind);

export const BOARD_TOOL_DEFS: ToolDef[] = [
  {
    name: 'board_list',
    description: 'The boards of this project with their item counts, and the frame framework this project uses. ' + BOARD_GUIDE,
    input_schema: { type: 'object', properties: {} }
  },
  {
    name: 'board_read',
    description: 'One board with the content of every item. Images are listed by file name, not inlined.',
    input_schema: {
      type: 'object',
      properties: {
        board: { type: 'string', description: 'Board id, the folder name under .feega/boards' }
      },
      required: ['board']
    }
  },
  {
    name: 'board_create',
    description: 'Create an empty board. The id comes from the title.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Name of the board' }
      },
      required: ['title']
    }
  },
  {
    name: 'board_add',
    description: 'Add an item to a board. A link takes an address. An image takes a data URL or a path inside the project. A frame takes the whole source file in the framework of the project. A view takes an app page route or its JSON. A component takes its JSON or a source file and export.',
    input_schema: {
      type: 'object',
      properties: {
        board: { type: 'string', description: 'Board id, the folder name under .feega/boards' },
        id: { type: 'string', description: 'Optional item id; one is made when left out' },
        kind: { type: 'string', enum: kindValues, description: 'text, doc (markdown), link, image, frame (a fixed-size post, poster or card), view (an app page) or component (a real app component on its own)' },
        content: { type: 'string', description: 'Text, markdown, link address, frame source, view JSON, component JSON, or an image data URL' },
        file: { type: 'string', description: 'For an image: a path inside the project; for a component: its source file' },
        route: { type: 'string', description: 'For a view: the app page path, for example /pricing' },
        device: { type: 'string', description: 'For a view: phone, tablet, laptop or desktop. Default phone' },
        export: { type: 'string', description: 'For a component: the name of the export; empty for the default export' },
        variants: { type: 'array', items: { type: 'object' }, description: 'For a component: variants with name and props' },
        width: { type: 'number', description: 'For a component: width of the area in pixels' },
        height: { type: 'number', description: 'For a component: height of the area in pixels' },
        x: { type: 'number' },
        y: { type: 'number' },
        w: { type: 'number' },
        h: { type: 'number' },
        nextTo: { type: 'array', items: { type: 'string' }, description: 'Item ids to sit beside: the new item lands to their right, top aligned' },
        author: { type: 'string', description: 'Who adds it, shown to the team. Default Agent' },
        name: { type: 'string', description: 'The name shown in the layers tree and above a frame' }
      },
      required: ['board', 'kind']
    }
  },
  {
    name: 'board_update',
    description: 'Change an item: its content, name, position or size. Give only what changes.',
    input_schema: {
      type: 'object',
      properties: {
        board: { type: 'string', description: 'Board id, the folder name under .feega/boards' },
        id: { type: 'string', description: 'Item id, from board_read' },
        content: { type: 'string', description: 'New content' },
        name: { type: 'string', description: 'New name; empty clears it' },
        x: { type: 'number' },
        y: { type: 'number' },
        w: { type: 'number' },
        h: { type: 'number' },
        hidden: { type: 'boolean' },
        locked: { type: 'boolean' }
      },
      required: ['board', 'id']
    }
  },
  {
    name: 'board_remove',
    description: 'Remove items from a board, with their files.',
    input_schema: {
      type: 'object',
      properties: {
        board: { type: 'string', description: 'Board id, the folder name under .feega/boards' },
        ids: { type: 'array', items: { type: 'string' }, description: 'Item ids' },
        id: { type: 'string', description: 'One item id' }
      },
      required: ['board']
    }
  }
];

const ok = (data: unknown, changed = false): ToolResult => ({ content: JSON.stringify(data), isError: false, changed });

const fail = (message: string): ToolResult => ({ content: JSON.stringify({ error: message }), isError: true, changed: false });

const needsWork = (message: string): ToolResult => ({ content: message, isError: false, changed: false });

const textOf = (value: unknown, field: string): string => {
  if (typeof value !== 'string') {
    throw new ToolError(`${field} must be text.`);
  }

  return value;
};

const numberAt = (value: unknown, field: string): number | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ToolError(`${field} must be a number.`);
  }

  return value;
};

const flagAt = (value: unknown, field: string): boolean | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new ToolError(`${field} must be true or false.`);
  }

  return value;
};

const projectOf = (ctx: BoardContext): TeamProject & { repo: string } => {
  if (!ctx.project.repo || !REPO.test(ctx.project.repo)) {
    throw new BoardsRefused(BoardsRefusal.NoConnection);
  }

  return { ...ctx.project, repo: ctx.project.repo };
};

async function branchOf(ctx: BoardContext): Promise<Snapshot> {
  try {
    return await ctx.snapshot();
  } catch (error) {
    if (error instanceof BoardsRefused) {
      throw error;
    }
    throw new BoardsRefused(BoardsRefusal.NoConnection);
  }
}

async function filesOf(ctx: BoardContext, deps: Deps | null): Promise<{ files: RepoFiles; project: TeamProject & { repo: string } }> {
  const project = projectOf(ctx);
  const branch = await branchOf(ctx);
  const { snapshot } = await shownWork(project, branch, deps);

  return { files: repoFiles(snapshot), project };
}

function beginWrite(ctx: BoardContext): Deps {
  if (ctx.access !== BoardAccess.Edit) {
    throw new BoardsRefused(BoardsRefusal.Forbidden);
  }
  if (!ctx.deps) {
    throw new BoardsRefused(BoardsRefusal.NoConnection);
  }
  projectOf(ctx);
  if (!mayWrite(`${ctx.userId}:${ctx.project.id}`, Date.now())) {
    throw new BoardsRefused(BoardsRefusal.TooOften);
  }

  return ctx.deps;
}

function savingOf(ctx: BoardContext, deps: Deps, project: TeamProject & { repo: string }): Saving {
  return { deps, project, snapshot: () => branchOf(ctx) };
}

const askOf = (edits: BoardEdits, contents: Map<string, Buffer>): Asked =>
  askedOf({
    edits,
    contents: Object.fromEntries([...contents].map(([sha, bytes]) => [sha, bytes.toString('base64')])),
    have: {}
  });

const summaryOf = (item: Placement): Record<string, unknown> => ({
  id: item.id,
  name: item.name,
  kind: item.kind,
  x: item.x,
  y: item.y,
  w: item.w,
  h: item.h,
  author: item.author,
  file: item.source
});

const readItemOf = (item: Item): Record<string, unknown> => ({
  ...summaryOf(item),
  ...(item.kind === ItemKind.Image ? {} : { content: item.content })
});

const linkOf = (board: string, item: Placement): string => `[${item.name ?? item.id}](feega:element/${board}/${item.id})`;

async function manifestOf(files: RepoFiles): Promise<string | null> {
  const entry = await files.file('package.json');
  if (!entry || entry.size > LIMITS.textBytes) {
    return null;
  }

  return (await files.blob(entry.sha)).toString('utf8');
}

async function framesOf(files: RepoFiles): Promise<Record<string, unknown>> {
  const support = supportOf(await manifestOf(files));
  if (!support.ok) {
    return { unsupported: support.reason };
  }

  return { framework: labelOfFlavor(support.flavor), file: `.${support.ext}`, write: guideOf(support.flavor) };
}

function linkBodyOf(content: string): string {
  if (parseLink(content)) {
    return content;
  }
  try {
    return linkContent(content.startsWith('http') ? content : `https://${content}`);
  } catch {
    throw new ToolError('That link is not valid.');
  }
}

function viewBodyOf(input: Record<string, unknown>): string {
  if (typeof input.content === 'string') {
    return input.content;
  }
  const route = textOf(input.route, 'route');
  const device = typeof input.device === 'string' ? input.device : 'phone';
  if (!(device in VIEW_DEVICES)) {
    throw new ToolError(`device must be one of ${Object.keys(VIEW_DEVICES).join(', ')}`);
  }

  return serializeView(blankView(route.startsWith('/') ? route : `/${route}`, device));
}

async function componentBodyOf(input: Record<string, unknown>): Promise<string> {
  if (typeof input.content === 'string') {
    return input.content;
  }
  const file = textOf(input.file, 'file');
  const exported = typeof input.export === 'string' ? input.export : '';
  const variants = Array.isArray(input.variants) ? (input.variants as Variant[]) : [];
  const base = variants.length > 0 ? withVariants(blankComponent(file, exported), variants) : blankComponent(file, exported);
  const spec = withArea(base, { w: numberAt(input.width, 'width'), h: numberAt(input.height, 'height') });

  return serializeComponent(spec);
}

async function imageOf(files: RepoFiles, input: Record<string, unknown>): Promise<{ bytes: Buffer; ext: string }> {
  if (typeof input.file === 'string') {
    const file = input.file;
    if (file.startsWith('/') || file.split('/').includes('..')) {
      throw new ToolError('The image file must be a path inside the project.');
    }
    const entry = await files.file(file);
    if (!entry) {
      throw new ToolError('That image file was not found in the project.');
    }
    if (entry.size > MAX_IMAGE_BYTES) {
      throw new BoardsRefused(BoardsRefusal.TooLarge);
    }
    const bytes = await files.blob(entry.sha);
    if (bytes.length > MAX_IMAGE_BYTES) {
      throw new BoardsRefused(BoardsRefusal.TooLarge);
    }

    return { bytes, ext: extOfImage(file) ?? 'png' };
  }
  if (typeof input.content !== 'string') {
    throw new ToolError('An image needs content as a data URL or file.');
  }
  const match = DATA_URL.exec(input.content);
  if (!match) {
    throw new ToolError('An image needs a data URL or file.');
  }
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new BoardsRefused(BoardsRefusal.TooLarge);
  }
  const ext = Object.entries(IMAGE_MIME).find(([, mime]) => mime === match[1])?.[0] ?? 'png';

  return { bytes, ext };
}

async function listTool(ctx: BoardContext): Promise<ToolResult> {
  const { files } = await filesOf(ctx, ctx.deps);

  return ok({ boards: await listBoards(files), frames: await framesOf(files) });
}

async function readTool(ctx: BoardContext, input: Record<string, unknown>): Promise<ToolResult> {
  const board = textOf(input.board, 'board');
  const { files, project } = await filesOf(ctx, ctx.deps);
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));

  return ok({ id: opened.board.id, title: opened.board.title, items: opened.board.items.map(readItemOf) });
}

async function createTool(ctx: BoardContext, input: Record<string, unknown>): Promise<ToolResult> {
  const deps = beginWrite(ctx);
  const project = projectOf(ctx);
  const title = titleOf({ title: input.title });
  const id = await createBoard(savingOf(ctx, deps, project), title);

  return ok({ board: { id, title } }, true);
}

type AddParts = { bytes: Buffer; ext: string; size: { w: number; h: number } };

async function addPartsOf(files: RepoFiles, input: Record<string, unknown>, kind: ItemKind): Promise<AddParts> {
  const fallback = KINDS[kind].size;
  if (kind === ItemKind.Image) {
    const image = await imageOf(files, input);
    const natural = pictureSize(image.bytes, image.ext);
    const size = sizeAsked({ w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') }, natural, fallback);

    return { bytes: image.bytes, ext: image.ext, size };
  }
  if (kind === ItemKind.Doc || kind === ItemKind.Text) {
    const body = textOf(input.content, 'content');
    const size = sizeAsked({ w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') }, null, fallback);

    return { bytes: Buffer.from(body, 'utf8'), ext: KINDS[kind].ext, size };
  }
  if (kind === ItemKind.Link) {
    const body = linkBodyOf(textOf(input.content, 'content'));
    const size = sizeAsked({ w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') }, null, fallback);

    return { bytes: Buffer.from(body, 'utf8'), ext: KINDS[kind].ext, size };
  }
  if (kind === ItemKind.Frame) {
    const body = textOf(input.content, 'content');
    const support = supportOf(await manifestOf(files));
    const stated = sizeOfFrameSource(body);
    const asked = { w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') };
    const size = stated ? { w: asked.w ?? stated.w, h: asked.h ?? stated.h } : sizeAsked(asked, null, fallback);

    return { bytes: Buffer.from(body, 'utf8'), ext: support.ok ? support.ext : KINDS[kind].ext, size };
  }
  if (kind === ItemKind.View) {
    const body = viewBodyOf(input);
    const device = typeof input.device === 'string' ? input.device : 'phone';
    const box = VIEW_DEVICES[device] ?? fallback;
    const size = sizeAsked({ w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') }, null, box);

    return { bytes: Buffer.from(body, 'utf8'), ext: KINDS[kind].ext, size };
  }
  const body = await componentBodyOf(input);
  const size = sizeAsked({ w: numberAt(input.w, 'w'), h: numberAt(input.h, 'h') }, null, fallback);

  return { bytes: Buffer.from(body, 'utf8'), ext: KINDS[kind].ext, size };
}

async function addTool(ctx: BoardContext, input: Record<string, unknown>): Promise<ToolResult> {
  const deps = beginWrite(ctx);
  const { files, project } = await filesOf(ctx, deps);
  const board = textOf(input.board, 'board');
  const kindValue = input.kind;
  if (typeof kindValue !== 'string' || !kindValues.includes(kindValue as ItemKind)) {
    throw new ToolError(`kind must be one of ${kindValues.join(', ')}`);
  }
  const kind = kindValue as ItemKind;
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));
  const current = opened.board.items;
  const wantedId = input.id === undefined ? undefined : textOf(input.id, 'id');
  const id = wantedId ?? `${kind}-${randomUUID().slice(0, 8)}`;
  if (!isSafeId(id)) {
    throw new ToolError('The item id is not valid.');
  }
  if (current.some((item) => item.id === id)) {
    throw new ToolError('An item with this id is already there.');
  }
  const parts = await addPartsOf(files, input, kind);
  const nextTo = Array.isArray(input.nextTo) ? input.nextTo.filter((one): one is string => typeof one === 'string') : undefined;
  let free = nextSlot(current);
  if (nextTo) {
    const neighbours = current.filter((item) => nextTo.includes(item.id));
    if (neighbours.length === 0) {
      throw new ToolError('nextTo names no item of this board.');
    }
    free = nextToBox(neighbours, current, parts.size);
  }
  const asked = { x: numberAt(input.x, 'x') ?? free.x, y: numberAt(input.y, 'y') ?? free.y };
  const spot = clearSpot(current, asked, parts.size);
  const author = input.author === undefined ? DEFAULT_AUTHOR : textOf(input.author, 'author');
  const name = input.name === undefined ? undefined : textOf(input.name, 'name');
  const placement: Placement = {
    id,
    kind,
    x: spot.x,
    y: spot.y,
    w: parts.size.w,
    h: parts.size.h,
    author,
    source: `${id}.${parts.ext}`,
    ...(name !== undefined && { name })
  };
  const content = shaOf(parts.bytes);
  const edits: BoardEdits = { items: [{ kind: EditKind.Add, item: placement, content }] };
  let sheet: Awaited<ReturnType<typeof saveBoard>>;
  try {
    sheet = await saveBoard(savingOf(ctx, deps, project), board, askOf(edits, new Map([[content, parts.bytes]])));
  } catch (error) {
    if (kind === ItemKind.View && error instanceof BoardsRefused && error.refusal === BoardsRefusal.Invalid) {
      return needsWork('This view cannot be added here right now. Call start_work to add it.');
    }
    throw error;
  }
  const placed = sheet.sheet.items.find((item) => item.id === id) ?? placement;

  return ok({ board, item: summaryOf(placed), link: linkOf(board, placed) }, true);
}

async function updateTool(ctx: BoardContext, input: Record<string, unknown>): Promise<ToolResult> {
  const deps = beginWrite(ctx);
  const { files, project } = await filesOf(ctx, deps);
  const board = textOf(input.board, 'board');
  const id = textOf(input.id, 'id');
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));
  const current = opened.board.items.find((item) => item.id === id);
  if (!current) {
    throw new ToolError('This item does not exist.');
  }
  const fields: Partial<Fields> = {};
  const x = numberAt(input.x, 'x');
  const y = numberAt(input.y, 'y');
  const w = numberAt(input.w, 'w');
  const h = numberAt(input.h, 'h');
  const hidden = flagAt(input.hidden, 'hidden');
  const locked = flagAt(input.locked, 'locked');
  if (x !== undefined) {
    fields.x = x;
  }
  if (y !== undefined) {
    fields.y = y;
  }
  if (w !== undefined) {
    fields.w = w;
  }
  if (h !== undefined) {
    fields.h = h;
  }
  if (hidden !== undefined) {
    fields.hidden = hidden;
  }
  if (locked !== undefined) {
    fields.locked = locked;
  }
  if (input.name !== undefined) {
    fields.name = input.name === null ? null : textOf(input.name, 'name');
  }
  const hasContent = input.content !== undefined;
  if (!hasContent && Object.keys(fields).length === 0) {
    throw new ToolError('Give something to change.');
  }
  const contents = new Map<string, Buffer>();
  let edit: ItemEdit;
  if (hasContent) {
    const body = textOf(input.content, 'content');
    const bytes = Buffer.from(body, 'utf8');
    const content = shaOf(bytes);
    contents.set(content, bytes);
    const { content: _shown, ...placed } = current;
    const entry = await files.file(`${boardDir(board)}${current.source}`);
    edit = { kind: EditKind.Change, id, now: fields, content: { was: entry?.sha ?? '', now: content }, item: placed };
  } else {
    edit = { kind: EditKind.Change, id, now: fields };
  }
  const sheet = await saveBoard(savingOf(ctx, deps, project), board, askOf({ items: [edit] }, contents));
  const updated = sheet.sheet.items.find((item) => item.id === id);

  return ok({ board, item: updated ? summaryOf(updated) : summaryOf(current), link: updated ? linkOf(board, updated) : linkOf(board, current) }, true);
}

async function removeTool(ctx: BoardContext, input: Record<string, unknown>): Promise<ToolResult> {
  const deps = beginWrite(ctx);
  const { files, project } = await filesOf(ctx, deps);
  const board = textOf(input.board, 'board');
  const raw = Array.isArray(input.ids) ? input.ids : typeof input.id === 'string' ? [input.id] : [];
  if (raw.length === 0) {
    throw new ToolError('Say which items to remove.');
  }
  const ids = [...new Set(raw.map((one) => textOf(one, 'ids')))];
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));
  const edits: ItemEdit[] = [];
  for (const id of ids) {
    const item = opened.board.items.find((one) => one.id === id);
    if (!item) {
      throw new ToolError('This item does not exist.');
    }
    const entry = await files.file(`${boardDir(board)}${item.source}`);
    edits.push({ kind: EditKind.Remove, id, content: entry?.sha ?? '' });
  }
  await saveBoard(savingOf(ctx, deps, project), board, askOf({ items: edits }, new Map()));

  return ok({ board, removed: ids }, true);
}

function refusedResult(error: BoardsRefused, name: string): ToolResult {
  switch (error.refusal) {
    case BoardsRefusal.NoConnection:
    case BoardsRefusal.Owned:
      return needsWork(WRITE_TOOLS.has(name) ? 'Boards cannot be changed here right now. Call start_work to do it.' : 'Boards cannot be read here right now. Call start_work to do it.');
    case BoardsRefusal.Forbidden:
      return fail('You do not have permission to change this project.');
    case BoardsRefusal.NotFound:
      return fail('This board does not exist.');
    case BoardsRefusal.TooLarge:
      return fail('That is too large to save.');
    case BoardsRefusal.TooOften:
      return fail('Too many board changes right now. Try again shortly.');
    case BoardsRefusal.Secret:
      return fail('That content looks like a secret key, so it was not saved.');
    case BoardsRefusal.Busy:
      return fail('Another change is saving right now. Try again.');
    default:
      return fail('That change could not be saved.');
  }
}

export async function runBoardTool(ctx: BoardContext, name: string, input: Record<string, unknown>): Promise<ToolResult> {
  try {
    switch (name) {
      case 'board_list':
        return await listTool(ctx);
      case 'board_read':
        return await readTool(ctx, input);
      case 'board_create':
        return await createTool(ctx, input);
      case 'board_add':
        return await addTool(ctx, input);
      case 'board_update':
        return await updateTool(ctx, input);
      case 'board_remove':
        return await removeTool(ctx, input);
      default:
        return fail('This tool does not exist.');
    }
  } catch (error) {
    if (error instanceof ToolError) {
      return fail(error.message);
    }
    if (error instanceof BoardsRefused) {
      return refusedResult(error, name);
    }
    return fail('That could not be done.');
  }
}
