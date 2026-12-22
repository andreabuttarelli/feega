import type { Ask, NewItem, Reply } from '../../../packages/boards/src/files';
import { centreOf, shelved, type Shelved } from './board-shelf';
import { withFrameSize, type FrameSize } from '../../../packages/boards/src/frame';
import type { FrameSupport } from '../../../packages/boards/src/frame-flavor';
import { KINDS, linkContent } from '../../../packages/boards/src/kinds';
import { serializeView, type ViewState, type ViewStep } from '../../../packages/boards/src/view';
import { ItemKind, nextSlot, type Board, type Box, type Item } from '../../../packages/boards/src/model';
import { ToHost, type HostMessage, type Pick } from '../messages';
import { cascade, createSteps, diffItems, type Reverted, type Steps } from './board-edit';
import { forgetBoards, type BoardsAt } from './board-resume';
import { distinctName } from './board-name';
import { settledBox } from './board-picture';
import type { Natural } from '../../../packages/boards/src/picture';
import { arrivedItem } from './board-arrival';
import { viewName } from './board-view';
import type { CanvasView } from './canvas-view';

type Send = (message: HostMessage) => void;

const SAVE_DELAY_MS = 250;
const CONTENT_DELAY_MS = 400;
const DEFAULT_TITLE = 'Untitled board';

export const boards = $state({ frames: null as FrameSupport | null, list: [] as Board[], open: null as string | null, item: null as string | null, tick: 0, selected: [] as string[], hover: null as string | null, reveal: null as { id: string; rect: Box | null; tick: number; mode: Reveal } | null, loaded: false, inside: null as string | null, lit: null as Pick | null, conflict: null as { board: string; item: string } | null, kept: 0, arrival: null as { id: string; tick: number } | null, retry: null as { id: string; tick: number } | null });

let send: Send = () => undefined;
let counter = 0;
const waiting = new Map<number, (reply: Reply) => void>();
const history = new Map<string, Steps>();
const placeTimers = new Map<string, Map<string, Box>>();
const contentTimers = new Map<string, ReturnType<typeof setTimeout>>();
const contentBases = new Map<string, string>();
let placeTimer: ReturnType<typeof setTimeout> | null = null;
let inflight = 0;
let stale = false;

export function connectBoards(to: Send) {
  send = to;
  void refresh();
}

function ask(request: Ask): Promise<Reply> {
  const id = ++counter;
  inflight++;

  return new Promise((resolve) => {
    waiting.set(id, (reply) => {
      inflight--;
      resolve(reply);
      inflight === 0 && stale && void refresh();
    });
    send({ kind: ToHost.Boards, id, ask: request });
  });
}

export function heardBoards(id: number, reply: Reply) {
  waiting.get(id)?.(reply);
  waiting.delete(id);
}

const pending = (): boolean => inflight > 0 || placeTimer !== null || contentTimers.size > 0;

export async function refresh() {
  if (pending()) {
    stale = true;

    return;
  }
  stale = false;
  const reply = await ask({ op: 'list' });
  if (reply.ok && reply.boards && !pending()) {
    boards.list.forEach((one) => history.get(one.id)?.settle(copyItems(one)));
    const open = boards.open;
    const known = boardOf(open)?.items.map((one) => one.id) ?? null;
    boards.list = reply.boards;
    const arrived = arrivedItem(known, boardOf(open)?.items.map((one) => one.id) ?? []);
    arrived && (boards.arrival = { id: arrived, tick: (boards.arrival?.tick ?? 0) + 1 });
    boards.frames = reply.frames ?? null;
    boards.loaded = true;
    forgetMissing(reply.boards.map((one) => one.id));
  }
}

export const boardsChanged = () => void refresh();

export const boardOf = (id: string | null): Board | null => boards.list.find((one) => one.id === id) ?? null;

export const noteCount = (board: Board): number => board.items.filter((item) => item.kind === ItemKind.Doc || item.kind === ItemKind.Text).length;

export function openBoard(id: string | null, item: string | null = null) {
  boards.open = id;
  boards.item = item;
  boards.selected = item ? [item] : [];
  boards.tick++;
  resumeChanged();
}

const VIEW_SAVE_DELAY_MS = 600;

export const resume = $state({ views: {} as Record<string, CanvasView> });

let resumeChanged: () => void = () => undefined;
let viewTimer: ReturnType<typeof setTimeout> | null = null;

export const watchResume = (changed: () => void) => (resumeChanged = changed);

export const boardsAtNow = (): BoardsAt => ({ open: boards.open, views: $state.snapshot(resume.views) });

export function restoreBoardsAt(at: BoardsAt) {
  boards.open = at.open;
  resume.views = at.views;
}

export function rememberView(board: string, view: CanvasView) {
  resume.views[board] = view;
  viewTimer && clearTimeout(viewTimer);
  viewTimer = setTimeout(() => resumeChanged(), VIEW_SAVE_DELAY_MS);
}

function forgetMissing(existing: string[]) {
  const at = forgetBoards(boardsAtNow(), existing);
  boards.open = at.open;
  resume.views = at.views;
}

export const linkNav = $state({ data: null as { kind: string; id: string } | null, tick: 0 });

export function openData(kind: string, id: string) {
  linkNav.data = { kind, id };
  linkNav.tick++;
}

const historyOf = (board: string): Steps => {
  if (!history.has(board)) {
    history.set(board, createSteps());
  }

  return history.get(board)!;
};

const copyItems = (board: Board): Item[] => board.items.map((one) => ({ ...one }));

function mutate(board: Board, change: () => void) {
  const steps = historyOf(board.id);
  steps.begin(copyItems(board));
  change();
  steps.settle(copyItems(board));
}

function flushPlacements(board: string) {
  const pendingBoxes = placeTimers.get(board);
  if (!pendingBoxes) {
    return;
  }
  placeTimers.delete(board);
  void ask({ op: 'place', board, boxes: [...pendingBoxes].map(([id, box]) => ({ id, ...box })) });
}

function savePlacements(board: string, boxes: Map<string, Box>) {
  const queued = placeTimers.get(board) ?? new Map<string, Box>();
  boxes.forEach((box, id) => queued.set(id, box));
  placeTimers.set(board, queued);
  placeTimer && clearTimeout(placeTimer);
  placeTimer = setTimeout(() => {
    placeTimer = null;
    [...placeTimers.keys()].forEach(flushPlacements);
  }, SAVE_DELAY_MS);
}

export function place(boardId: string, boxes: ({ id: string } & Box)[], record: boolean) {
  const board = boardOf(boardId);
  if (!board) {
    return;
  }
  const apply = () => boxes.forEach(({ id, ...box }) => Object.assign(board.items.find((one) => one.id === id) ?? {}, box));
  record ? mutate(board, apply) : apply();
  savePlacements(boardId, new Map(boxes.map(({ id, x, y, w, h }) => [id, { x, y, w, h }])));
}

export function setFrameSize(boardId: string, id: string, size: FrameSize) {
  const item = boardOf(boardId)?.items.find((one) => one.id === id);
  if (!item) {
    return;
  }
  place(boardId, [{ id, x: item.x, y: item.y, w: size.w, h: size.h }], true);
  writeContent(boardId, id, withFrameSize(item.content, size));
}

export function resizeFrame(boardId: string, id: string, size: FrameSize) {
  const item = boardOf(boardId)?.items.find((one) => one.id === id);
  if (!item) {
    return;
  }
  place(boardId, [{ id, x: item.x, y: item.y, w: size.w, h: size.h }], true);
  writeContent(boardId, id, withFrameSize(item.content, size));
}

export function renameItem(boardId: string, id: string, name: string) {
  const board = boardOf(boardId);
  const item = board?.items.find((one) => one.id === id);
  if (!board || !item) {
    return;
  }
  const clean = name.trim();
  mutate(board, () => (item.name = clean || undefined));
  void ask({ op: 'update', board: boardId, id, patch: { name: clean } });
}

export function checkpoint(boardId: string) {
  const board = boardOf(boardId);
  board && historyOf(boardId).begin(copyItems(board));
}

export function writeContent(boardId: string, id: string, content: string) {
  const board = boardOf(boardId);
  const item = board?.items.find((one) => one.id === id);
  if (!item || item.content === content) {
    return;
  }
  const key = `${boardId}/${id}`;
  contentBases.has(key) || contentBases.set(key, item.content);
  item.content = content;
  clearTimeout(contentTimers.get(key));
  contentTimers.set(
    key,
    setTimeout(() => {
      contentTimers.delete(key);
      const base = contentBases.get(key);
      contentBases.delete(key);
      void ask({ op: 'update', board: boardId, id, patch: { content, base } }).then((reply) => reply.ok && reply.conflict && keptBoth(boardId, reply.conflict));
    }, CONTENT_DELAY_MS)
  );
}

const ID_SEPARATOR: Record<ItemKind, string> = { [ItemKind.Text]: '-', [ItemKind.Image]: '-', [ItemKind.Link]: '-', [ItemKind.Doc]: '-', [ItemKind.Frame]: '', [ItemKind.View]: '-', [ItemKind.Component]: '-' };

export const idOf = (kind: ItemKind): string => `${kind}${ID_SEPARATOR[kind]}${Math.random().toString(36).slice(2, 8)}`;

export type Fresh = { kind: ItemKind; content: string; at?: { x: number; y: number }; ext?: string; author?: string | null; size?: { w: number; h: number } };

export const naturals = $state<Record<string, Natural>>({});

const unsized = new Set<string>();

export function pictureLoaded(id: string, natural: Natural) {
  naturals[id] = natural;
  if (!unsized.delete(id)) {
    return;
  }
  const board = boards.open && boardOf(boards.open);
  const item = board && board.items.find((one) => one.id === id);
  item && place(board.id, [settledBox(item, natural)], false);
}

export function addItem(boardId: string, fresh: Fresh): string | null {
  const board = boardOf(boardId);
  if (!board || !KINDS[fresh.kind].valid(fresh.content)) {
    return null;
  }
  const spec = KINDS[fresh.kind];
  const size = fresh.size ?? spec.size;
  const id = idOf(fresh.kind);
  const slot = fresh.at ? cascade(board.items, { x: Math.round(fresh.at.x - size.w / 2), y: Math.round(fresh.at.y - size.h / 2) }, size) : nextSlot(board.items);
  const item: Item = { id, kind: fresh.kind, ...slot, ...size, author: fresh.author ?? null, source: `${id}.${fresh.ext ?? spec.ext}`, content: fresh.content };
  const input: NewItem = { kind: fresh.kind, content: fresh.content, id, ...slot, ...size, ext: fresh.ext, author: item.author };
  mutate(board, () => board.items.push(item));
  fresh.kind === ItemKind.Image && !fresh.size && unsized.add(id);
  void ask({ op: 'add', board: boardId, item: input }).then((reply) => fresh.kind === ItemKind.Link && reply.ok && unfurl(boardId, id));
  boards.selected = [id];
  boardId === boards.open && revealItem(id);

  return id;
}

async function unfurl(boardId: string, id: string) {
  const reply = await ask({ op: 'unfurl', board: boardId, id });
  const item = boardOf(boardId)?.items.find((one) => one.id === id);
  if (reply.ok && reply.item && item) {
    item.content = reply.item.content;
  }
}

export type NewView = { route: string; device: string | null; size: { w: number; h: number }; scroll?: ViewState['scroll']; steps?: ViewStep[]; at?: { x: number; y: number } };

export const viewFresh = ({ route, device, size, scroll, steps, at }: NewView): Fresh => ({ kind: ItemKind.View, content: serializeView({ route, device, scroll: scroll ?? { top: 0, inner: [] }, steps: steps ?? [] }), size, at });

export async function addAppView(boardId: string | null, view: NewView): Promise<Placed | null> {
  const placed = await addToBoard(boardId, viewFresh(view));
  const board = placed && boardOf(placed.board);
  const item = board && board.items.find((one) => one.id === placed.item);
  if (board && item) {
    const taken = board.items.filter((one) => one !== item && one.kind === ItemKind.View).map((one) => one.name || viewName(one));
    const name = distinctName(viewName(item), taken);
    name === viewName(item) || renameItem(board.id, item.id, name);
  }

  return placed;
}

export const addLink = (boardId: string, url: string, at?: { x: number; y: number }): string | null => addItem(boardId, { kind: ItemKind.Link, content: linkContent(url), at });

export function removeItems(boardId: string, ids: string[]) {
  const board = boardOf(boardId);
  if (!board || ids.length === 0) {
    return;
  }
  mutate(board, () => (board.items = board.items.filter((one) => !ids.includes(one.id))));
  boards.selected = boards.selected.filter((id) => !ids.includes(id));
  void ask({ op: 'remove', board: boardId, ids });
}

const OFFSET = 32;

export function duplicate(boardId: string, ids: string[]) {
  const board = boardOf(boardId);
  const sources = board?.items.filter((one) => ids.includes(one.id)) ?? [];
  const made = sources.flatMap((one) => {
    const id = addItem(boardId, { kind: one.kind, content: one.content, at: { x: one.x + one.w / 2 + OFFSET, y: one.y + one.h / 2 + OFFSET }, ext: one.source.split('.').pop(), author: one.author });
    id && place(boardId, [{ id, x: one.x + OFFSET, y: one.y + OFFSET, w: one.w, h: one.h }], false);

    return id ? [id] : [];
  });
  boards.selected = made;
}

let shelf: Shelved[] = [];

export function shelve(boardId: string, ids: string[]): boolean {
  const items = boardOf(boardId)?.items.filter((one) => ids.includes(one.id)) ?? [];
  shelf = items.length ? shelved(items) : [];

  return shelf.length > 0;
}

export function unshelve(boardId: string, at: { x: number; y: number }) {
  const made = shelf.flatMap((one) => {
    const id = addItem(boardId, { kind: one.kind, content: one.content, at: centreOf(one, at), ext: one.ext, author: one.author, size: { w: one.w, h: one.h } });

    return id ? [id] : [];
  });
  boards.selected = made;
}

export function reorder(boardId: string, ids: string[]) {
  const board = boardOf(boardId);
  if (!board) {
    return;
  }
  mutate(board, () => (board.items = [...ids.flatMap((id) => board.items.filter((one) => one.id === id)), ...board.items.filter((one) => !ids.includes(one.id))]));
  void ask({ op: 'order', board: boardId, ids });
}

export enum Landing {
  Open = 'open',
  Stay = 'stay'
}

export type Placed = { board: string; item: string };

async function createBoard(title: string): Promise<string | null> {
  const reply = await ask({ op: 'create', title });
  if (!reply.ok || !reply.board) {
    return null;
  }
  boards.list = [...boards.list, reply.board];

  return reply.board.id;
}

export async function newBoard(title: string = DEFAULT_TITLE) {
  const id = await createBoard(title);
  id && openBoard(id);

  return id;
}

export async function addToBoard(boardId: string | null, fresh: Fresh, landing: Landing = Landing.Open): Promise<Placed | null> {
  const target = boardId ?? (await createBoard(DEFAULT_TITLE));
  const item = target ? addItem(target, fresh) : null;
  if (!target || !item) {
    return null;
  }
  landing === Landing.Open && openBoard(target);

  return { board: target, item };
}

function keptBoth(board: string, item: string) {
  boards.conflict = { board, item };
  stale = true;
  void refresh();
}

export const boardToast = $state<{ placed: Placed | null }>({ placed: null });

export function renameBoard(id: string, title: string) {
  const board = boardOf(id);
  if (!board || !title.trim()) {
    return;
  }
  board.title = title.trim();
  void ask({ op: 'rename', board: id, title }).then((reply) => {
    if (!reply.ok || !reply.board || reply.board.id === id) {
      return;
    }
    Object.assign(board, reply.board);
    boards.open === id && openBoard(reply.board.id);
  });
}

export function deleteBoard(id: string) {
  boards.list = boards.list.filter((one) => one.id !== id);
  boards.open === id && openBoard(null);
  void ask({ op: 'delete', board: id });
}

function restore(board: Board, reverted: Reverted | null) {
  if (!reverted) {
    return;
  }
  const asks = diffItems(board.id, board.items, reverted.items);
  board.items = reverted.items;
  boards.selected = boards.selected.filter((id) => reverted.items.some((one) => one.id === id));
  boards.kept = reverted.kept.length;
  asks.forEach((one) => void ask(one));
}

export const undo = (boardId: string) => {
  const board = boardOf(boardId);
  board && restore(board, historyOf(boardId).undo(copyItems(board)));
};

export const redo = (boardId: string) => {
  const board = boardOf(boardId);
  board && restore(board, historyOf(boardId).redo(copyItems(board)));
};

export async function saveExport(board: string, id: string, scale: number, png: string): Promise<string | null> {
  const reply = await ask({ op: 'export', board, id, scale, png });

  return reply.ok ? (reply.file ?? null) : null;
}

export const openUrl = (url: string) => send({ kind: ToHost.External, url });

export async function setLink(boardId: string, id: string, url: string) {
  const item = boardOf(boardId)?.items.find((one) => one.id === id);
  if (!item || item.kind !== ItemKind.Link) {
    return;
  }
  const content = linkContent(url);
  checkpoint(boardId);
  item.content = content;
  await ask({ op: 'update', board: boardId, id, patch: { content } });
  await unfurl(boardId, id);
}

export const flaggedIds = (board: Board, flag: 'hidden' | 'locked'): string[] => board.items.filter((one) => one[flag]).map((one) => one.id);

export function toggleFlag(flag: 'hidden' | 'locked', boardId: string, id: string) {
  const board = boardOf(boardId);
  const item = board?.items.find((one) => one.id === id);
  if (!board || !item) {
    return;
  }
  const on = !item[flag];
  mutate(board, () => (item[flag] = on || undefined));
  void ask({ op: 'update', board: boardId, id, patch: { [flag]: on } });
}

export const retryRead = (id: string) => (boards.retry = { id, tick: (boards.retry?.tick ?? 0) + 1 });

export enum Reveal {
  Workable = 'workable',
  Fit = 'fit'
}

export function revealItem(id: string, rect: Box | null = null, mode: Reveal = Reveal.Workable) {
  boards.hover = null;
  boards.reveal = { id, rect, tick: (boards.reveal?.tick ?? 0) + 1, mode };
}

export const readFrameTree = (board: string, id: string): Promise<Reply> => ask({ op: 'tree', board, id });
