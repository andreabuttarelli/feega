import type { Shown } from './board-area-shown';
import type { Ask, NewItem, Reply } from '../../../packages/boards/src/files';
import { shelved, type Shelved } from './board-shelf';
import { withFrameSize, type FrameSize } from '../../../packages/boards/src/frame';
import type { FrameSupport } from '../../../packages/boards/src/frame-flavor';
import { KINDS, linkContent } from '../../../packages/boards/src/kinds';
import { serializeView, type ViewState, type ViewStep } from '../../../packages/boards/src/view';
import { ItemKind, nextSlot, slug, type Board, type Box, type Item } from '../../../packages/boards/src/model';
import { ToHost, type HostMessage, type Pick } from '../messages';
import { cascade, createSteps, diffItems, type Reverted, type Steps } from './board-edit';
import { copyPlan, releasedEnds, remapContent, wireBoxes, withLinks, type ContentChange } from './board-diagram';
import { forgetBoards, type BoardsAt } from './board-resume';
import { distinctName } from './board-name';
import { settledBox } from './board-picture';
import type { Natural } from '../../../packages/boards/src/picture';
import { arrivedItem } from './board-arrival';
import { mergeBoards, type Known } from './board-merge';
import { viewName } from './board-view';
import type { CanvasView } from './canvas-view';

type Send = (message: HostMessage) => void;

const SAVE_DELAY_MS = 250;
const CONTENT_DELAY_MS = 400;
const DEFAULT_TITLE = 'Untitled board';

export const boards = $state({ draft: null as string | null, frames: null as FrameSupport | null, list: [] as Board[], open: null as string | null, item: null as string | null, tick: 0, exporting: null as string | null, selected: [] as string[], hover: null as string | null, reveal: null as { id: string; rect: Box | null; tick: number; mode: Reveal } | null, loaded: false, inside: null as string | null, lit: null as Pick | null, conflict: null as { board: string; item: string } | null, kept: 0, arrival: null as { id: string; tick: number } | null, retry: null as { id: string; tick: number } | null, shown: null as Shown, unsaved: false });

let send: Send = () => undefined;
let counter = 0;
const waiting = new Map<number, (reply: Reply) => void>();
const history = new Map<string, Steps>();
const placeTimers = new Map<string, Map<string, Partial<Box>>>();
const contentTimers = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>();
const contentBases = new Map<string, string>();
let placeTimer: ReturnType<typeof setTimeout> | null = null;
let inflight = 0;
let stale = false;
let reading = false;
let writes = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let attempts = 0;
const known: Known = new Map();
const owed = new Map<string, Partial<Box>>();

const RETRY_DELAY_MS = 1000;
const MAX_RETRY_STEPS = 5;
const MAX_RETRIES = 12;

const WRITES = new Set<Ask['op']>(['create', 'rename', 'delete', 'add', 'update', 'place', 'order', 'remove', 'unfurl']);

export function connectBoards(to: Send) {
  send = to;
  void refresh();
}

let making: Promise<Reply> | null = null;

function saveDraft(request: Ask) {
  if (!boards.draft || !WRITES.has(request.op) || !('board' in request) || request.board !== boards.draft) {
    return;
  }
  const id = boards.draft;
  boards.draft = null;
  making = ask({ op: 'create', title: DEFAULT_TITLE }).then((reply) => {
    making = null;
    reply.ok || (boards.draft = id);

    return reply;
  });
}

function ask(request: Ask): Promise<Reply> {
  saveDraft(request);
  if (making && request.op !== 'create' && request.op !== 'list') {
    return making.then((reply) => (reply.ok ? ask(request) : reply));
  }

  const id = ++counter;
  const writing = WRITES.has(request.op);
  inflight++;
  writing && writes++;

  return new Promise((resolve) => {
    waiting.set(id, (reply) => {
      inflight--;
      writing && writes++;
      writing && confirm(request, reply);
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

const knownItems = (board: string): Item[] => known.get(board)?.items ?? [];

function confirm(request: Ask, reply: Reply) {
  if (!reply.ok) {
    unsavedNow();

    return;
  }
  confirmed(request, reply);
  request.op === 'add' && reply.item && replace(request.board, reply.item);
  boards.unsaved && retrySoon();
}

function confirmed(request: Ask, reply: Extract<Reply, { ok: true }>) {
  if (request.op === 'create' && reply.board) {
    known.set(reply.board.id, { title: reply.board.title, items: [] });
  }
  if (request.op === 'rename' && reply.board) {
    const was = known.get(request.board);
    known.delete(request.board);
    known.set(reply.board.id, { title: reply.board.title, items: was?.items ?? [] });
  }
  if (request.op === 'delete') {
    known.delete(request.board);
  }
  const at = 'board' in request ? known.get(request.board) : undefined;
  if (!at) {
    return;
  }
  if (request.op === 'add' && reply.item) {
    at.items = [...at.items.filter((one) => one.id !== reply.item!.id), { ...reply.item }];
  }
  if ((request.op === 'update' || request.op === 'unfurl') && reply.item) {
    at.items = at.items.map((one) => (one.id === reply.item!.id ? { ...reply.item! } : one));
  }
  if (request.op === 'place') {
    const boxes = new Map(request.boxes.map(({ id, ...box }) => [id, box]));
    at.items = at.items.map((one) => (boxes.has(one.id) ? { ...one, ...boxes.get(one.id) } : one));
    settleOwed(request.board, request.boxes);
  }
  if (request.op === 'remove') {
    at.items = at.items.filter((one) => !request.ids.includes(one.id));
  }
  if (request.op === 'order') {
    at.items = [...request.ids.flatMap((id) => at.items.filter((one) => one.id === id)), ...at.items.filter((one) => !request.ids.includes(one.id))];
  }
}

function replace(board: string, made: Item) {
  const mine = boardOf(board)?.items.find((one) => one.id === made.id);
  mine && queuePlacements(board, [{ id: mine.id, x: mine.x, y: mine.y, w: mine.w, h: mine.h }]);
}

function unsavedNow() {
  boards.unsaved = true;
  retrySoon();
}

function retrySoon() {
  if (retryTimer) {
    return;
  }
  if (attempts >= MAX_RETRIES) {
    return;
  }
  attempts++;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    resync();
  }, RETRY_DELAY_MS * Math.min(attempts, MAX_RETRY_STEPS));
}

function unsavedAsks(): Ask[] {
  const gone = [...known.keys()].filter((id) => !boardOf(id)).map((board): Ask => ({ op: 'delete', board }));
  const edits = boards.list.flatMap((one) => {
    const at = known.get(one.id)?.items ?? (one.id === boards.draft ? [] : null);

    return at ? diffItems(one.id, at, one.items).map((one) => partial(one, at)) : [];
  });
  const titles = boards.list.flatMap((one): Ask[] => (known.has(one.id) && known.get(one.id)!.title !== one.title ? [{ op: 'rename', board: one.id, title: one.title }] : []));

  return [...gone, ...titles, ...edits];
}

function partial(request: Ask, disk: Item[]): Ask {
  if (request.op !== 'place') {
    return request;
  }
  const boxes = request.boxes.map(({ id, ...box }) => {
    const was = disk.find((one) => one.id === id);

    return { id, ...Object.fromEntries(BOX_FIELDS.filter((field) => !was || was[field] !== box[field as keyof Box]).map((field) => [field, box[field as keyof Box]])) };
  });

  return { ...request, boxes };
}

function resync() {
  if (pending()) {
    retrySoon();

    return;
  }
  const asks = unsavedAsks();
  if (asks.length === 0) {
    boards.unsaved = false;
    attempts = 0;

    return;
  }
  asks.forEach((one) => void ask(one));
}

export async function refresh() {
  if (reading) {
    stale = true;

    return;
  }
  reading = true;
  stale = false;
  const at = writes;
  const reply = await ask({ op: 'list' });
  reading = false;
  if (reply.ok && reply.boards) {
    writes === at ? take(reply.boards, reply.frames) : (stale = true);
  }
  stale && inflight === 0 && void refresh();
}

function adopted(next: Board): Board {
  const own = boardOf(next.id);
  if (!own) {
    return next;
  }
  const items = next.items.map((made) => {
    const mine = own.items.find((one) => one.id === made.id);
    if (!mine) {
      return made;
    }
    (Object.keys(mine) as (keyof Item)[]).forEach((key) => key in made || delete mine[key]);

    return Object.assign(mine, made);
  });
  own.title = next.title;
  own.items = items;

  return own;
}

function take(remote: Board[], frames: FrameSupport | undefined) {
  const open = boards.open;
  const before = boardOf(open)?.items.map((one) => one.id) ?? null;
  const merged = mergeBoards(boards.list, known, remote);
  boards.list = merged.boards.map(adopted);
  remote.forEach((one) => history.get(one.id)?.absorb(knownItems(one.id), one.items));
  known.clear();
  remote.forEach((one) => known.set(one.id, { title: one.title, items: one.items.map((it) => ({ ...it })) }));
  const arrived = arrivedItem(before, boardOf(open)?.items.map((one) => one.id) ?? []);
  arrived && (boards.arrival = { id: arrived, tick: (boards.arrival?.tick ?? 0) + 1 });
  boards.frames = frames ?? null;
  boards.loaded = true;
  forgetMissing(boards.list.map((one) => one.id));
  merged.resend && unsavedNow();
}

const READ_WAIT_MS = 1500;
const READ_POLL_MS = 100;

export async function whenRead<T>(find: () => T | null): Promise<T | null> {
  const end = Date.now() + READ_WAIT_MS;
  while (find() === null && Date.now() < end) {
    void refresh();
    await new Promise((resolve) => setTimeout(resolve, READ_POLL_MS));
  }

  return find();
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

export function forgetView(board: string) {
  delete resume.views[board];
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

function savePlacements(board: string, boxes: Map<string, Partial<Box>>) {
  const queued = placeTimers.get(board) ?? new Map<string, Partial<Box>>();
  boxes.forEach((box, id) => queued.set(id, { ...queued.get(id), ...box }));
  placeTimers.set(board, queued);
  placeTimer && clearTimeout(placeTimer);
  placeTimer = setTimeout(() => {
    placeTimer = null;
    [...placeTimers.keys()].forEach(flushPlacements);
  }, SAVE_DELAY_MS);
}

const BOX_FIELDS = ['x', 'y', 'w', 'h'] as const;

function deltaOf(board: string, id: string, box: Box): Partial<Box> {
  const owing = owed.get(`${board}/${id}`);
  const disk = knownItems(board).find((one) => one.id === id);
  const delta: Partial<Box> = {};
  BOX_FIELDS.forEach((field) => box[field] !== (owing?.[field] ?? disk?.[field]) && (delta[field] = box[field]));

  return delta;
}

function owe(board: string, id: string, delta: Partial<Box>) {
  const key = `${board}/${id}`;
  owed.set(key, { ...owed.get(key), ...delta });
}

function settleOwed(board: string, boxes: ({ id: string } & Partial<Box>)[]) {
  boxes.forEach(({ id, ...sent }) => {
    const key = `${board}/${id}`;
    const left = { ...owed.get(key) };
    BOX_FIELDS.forEach((field) => left[field] === sent[field] && delete left[field]);
    Object.keys(left).length ? owed.set(key, left) : owed.delete(key);
  });
}

export function place(boardId: string, boxes: ({ id: string } & Box)[], record: boolean) {
  const board = boardOf(boardId);
  if (!board) {
    return;
  }
  const apply = () => boxes.forEach(({ id, ...box }) => Object.assign(board.items.find((one) => one.id === id) ?? {}, box));
  record ? mutate(board, apply) : apply();
  queuePlacements(boardId, boxes);
}

function queuePlacements(boardId: string, boxes: ({ id: string } & Box)[]) {
  const deltas = new Map<string, Partial<Box>>();
  boxes.forEach(({ id, x, y, w, h }) => {
    const delta = deltaOf(boardId, id, { x, y, w, h });
    Object.keys(delta).length && deltas.set(id, delta);
    owe(boardId, id, delta);
  });
  deltas.size && savePlacements(boardId, deltas);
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
  clearTimeout(contentTimers.get(key)?.timer);
  const run = () => {
    contentTimers.delete(key);
    const base = contentBases.get(key);
    contentBases.delete(key);
    void ask({ op: 'update', board: boardId, id, patch: { content, base } }).then((reply) => reply.ok && reply.conflict && keptBoth(boardId, reply.conflict));
  };
  contentTimers.set(key, { timer: setTimeout(run, CONTENT_DELAY_MS), run });
}

export function flushContents() {
  [...contentTimers.values()].forEach(({ timer, run }) => (clearTimeout(timer), run()));
}

export function flushBoards() {
  placeTimer && clearTimeout(placeTimer);
  placeTimer = null;
  [...placeTimers.keys()].forEach(flushPlacements);
  flushContents();
}

export function closeBoards() {
  flushBoards();
  send = () => undefined;
  retryTimer && clearTimeout(retryTimer);
  retryTimer = null;
  inflight = attempts = 0;
  reading = stale = false;
  [waiting, history, known, owed].forEach((one) => one.clear());
  Object.assign(boards, { list: [], open: null, item: null, selected: [], inside: null, hover: null, loaded: false, unsaved: false, conflict: null, arrival: null });
}

export function peerMoved(boardId: string, boxes: ({ id: string } & Box)[]) {
  const items = boardOf(boardId)?.items ?? [];
  const before = knownItems(boardId);
  const moved = new Map(boxes.filter(({ id }) => !owed.has(`${boardId}/${id}`)).map(({ id, ...box }) => [id, box]));
  const after = before.map((one) => (moved.has(one.id) ? { ...one, ...moved.get(one.id) } : one));
  items.forEach((one) => Object.assign(one, moved.get(one.id)));
  history.get(boardId)?.absorb(before, after);
  known.has(boardId) && (known.get(boardId)!.items = after);
}

const ID_SEPARATOR: Record<ItemKind, string> = { [ItemKind.Text]: '-', [ItemKind.Image]: '-', [ItemKind.Link]: '-', [ItemKind.Doc]: '-', [ItemKind.Frame]: '', [ItemKind.View]: '-', [ItemKind.Component]: '-', [ItemKind.Shape]: '-', [ItemKind.Connector]: '-' };

export const idOf = (kind: ItemKind): string => `${kind}${ID_SEPARATOR[kind]}${Math.random().toString(36).slice(2, 8)}`;

export type Fresh = { kind: ItemKind; content: string; at?: { x: number; y: number }; ext?: string; author?: string | null; size?: { w: number; h: number }; id?: string; box?: Box };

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
  const size = fresh.box ? { w: Math.max(1, Math.round(fresh.box.w)), h: Math.max(1, Math.round(fresh.box.h)) } : (fresh.size ?? spec.size);
  const id = fresh.id ?? idOf(fresh.kind);
  const slot = fresh.box ? { x: Math.round(fresh.box.x), y: Math.round(fresh.box.y) } : fresh.at ? cascade(board.items, { x: Math.round(fresh.at.x - size.w / 2), y: Math.round(fresh.at.y - size.h / 2) }, size) : nextSlot(board.items);
  const item: Item = { id, kind: fresh.kind, ...slot, ...size, author: fresh.author ?? null, source: `${id}.${fresh.ext ?? spec.ext}`, content: fresh.content };
  const input: NewItem = { kind: fresh.kind, content: fresh.content, id, ...slot, ...size, ext: fresh.ext, author: item.author };
  mutate(board, () => board.items.push(item));
  fresh.kind === ItemKind.Image && !fresh.size && !fresh.box && unsized.add(id);
  void ask({ op: 'add', board: boardId, item: input }).then((reply) => void (fresh.kind === ItemKind.Link && reply.ok && unfurl(boardId, id)));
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

export function editItems(boardId: string, changes: ContentChange[]) {
  const board = boardOf(boardId);
  if (!board) {
    return;
  }
  const edits = changes.flatMap(({ id, content }) => {
    const item = board.items.find((one) => one.id === id);

    return item && item.content !== content ? [{ item, content }] : [];
  });
  if (edits.length === 0) {
    return;
  }
  mutate(board, () => edits.forEach(({ item, content }) => (item.content = content)));
  edits.forEach(({ item, content }) => void ask({ op: 'update', board: boardId, id: item.id, patch: { content } }));
}

export function removeItems(boardId: string, ids: string[]) {
  const board = boardOf(boardId);
  if (!board || ids.length === 0) {
    return;
  }
  const gone = new Set(ids);
  const changes = releasedEnds(board.items, ids);
  mutate(board, () => {
    board.items = board.items.filter((one) => !gone.has(one.id));
    for (const change of changes) {
      const item = board.items.find((one) => one.id === change.id);
      if (item) {
        item.content = change.content;
      }
    }
    for (const box of wireBoxes(board.items, changes.map((one) => one.id))) {
      const item = board.items.find((one) => one.id === box.id);
      if (item) {
        Object.assign(item, { x: box.x, y: box.y, w: box.w, h: box.h });
      }
    }
  });
  boards.selected = boards.selected.filter((id) => !gone.has(id));
  void ask({ op: 'remove', board: boardId, ids });
  changes.forEach(({ id, content }) => void ask({ op: 'update', board: boardId, id, patch: { content } }));
  const boxes = wireBoxes(board.items, changes.map((one) => one.id));
  boxes.length && void ask({ op: 'place', board: boardId, boxes });
}

const OFFSET = 32;

type Planned = { id: string; kind: ItemKind; content: string; author: string | null; ext: string; box: Box };

function addPlanned(boardId: string, planned: Planned[]): string[] {
  const board = boardOf(boardId);
  if (!board || planned.length === 0) {
    return [];
  }
  const made: Item[] = [];
  mutate(board, () => {
    for (const one of planned) {
      const item: Item = { id: one.id, kind: one.kind, x: Math.round(one.box.x), y: Math.round(one.box.y), w: Math.max(1, Math.round(one.box.w)), h: Math.max(1, Math.round(one.box.h)), author: one.author, source: `${one.id}.${one.ext}`, content: one.content };
      board.items.push(item);
      made.push(item);
    }
    const wires = new Map(wireBoxes(board.items, made.filter((one) => one.kind === ItemKind.Connector).map((one) => one.id)).map((box) => [box.id, box]));
    wires.forEach(({ id, ...box }) => Object.assign(board.items.find((one) => one.id === id)!, box));
  });
  for (const item of made) {
    const input: NewItem = { kind: item.kind, content: item.content, id: item.id, x: item.x, y: item.y, w: item.w, h: item.h, author: item.author, ext: item.source.split('.').pop() };
    void ask({ op: 'add', board: boardId, item: input });
  }
  boards.selected = made.map((one) => one.id);

  return boards.selected;
}

export function duplicate(boardId: string, ids: string[]) {
  const board = boardOf(boardId);
  if (!board) {
    return;
  }
  const plan = copyPlan(board.items, ids, (kind) => idOf(kind), { dx: OFFSET, dy: OFFSET });
  addPlanned(boardId, plan.map((one) => ({ ...one, box: { x: one.x + OFFSET, y: one.y + OFFSET, w: one.w, h: one.h } })));
}

let shelf: Shelved[] = [];

export function shelve(boardId: string, ids: string[]): boolean {
  const items = boardOf(boardId)?.items ?? [];
  const chosen = new Set(withLinks(items, ids));
  const picked = items.filter((one) => chosen.has(one.id));
  shelf = picked.length ? shelved(picked) : [];

  return shelf.length > 0;
}

export function unshelve(boardId: string, at: { x: number; y: number }) {
  if (shelf.length === 0) {
    return;
  }
  const left = shelf[0].left;
  const top = shelf[0].top;
  const shift = { dx: at.x - left, dy: at.y - top };
  const map = new Map(shelf.map((one) => [one.id, idOf(one.kind)]));
  const planned = shelf.map((one) => ({
    id: map.get(one.id)!,
    kind: one.kind,
    content: remapContent({ kind: one.kind, content: one.content }, map, shift),
    author: one.author,
    ext: one.ext,
    box: { x: at.x + one.dx, y: at.y + one.dy, w: one.w, h: one.h }
  }));
  addPlanned(boardId, planned);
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

export function draftBoard(): string {
  const id = slug(DEFAULT_TITLE, (one) => boardOf(one) !== null);
  boards.list = [...boards.list, { id, title: DEFAULT_TITLE, items: [] }];
  boards.draft = id;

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
    board.id = reply.board.id;
    board.title = reply.board.title;
    boards.open === id && openBoard(reply.board.id);
  });
}

export function deleteBoard(id: string) {
  boards.list = boards.list.filter((one) => one.id !== id);
  boards.open === id && openBoard(null);
  if (boards.draft === id) {
    boards.draft = null;
    return;
  }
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

export async function saveExport(board: string, id: string, scale: number, png: string, downloads: boolean): Promise<{ file: string | null; saved: string | null } | null> {
  const reply = await ask({ op: 'export', board, id, scale, png, downloads });

  return reply.ok ? { file: reply.file ?? null, saved: reply.saved ?? null } : null;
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

export const readSource = (path: string): Promise<Reply> => ask({ op: 'source', path });

export const readPictures = (board: string): Promise<Reply> => ask({ op: 'pictures', board });

export const writePicture = (board: string, id: string, stamp: string, webp: string): Promise<Reply> => ask({ op: 'picture', board, id, stamp, webp });

export const readFrameTree = (board: string, id: string): Promise<Reply> => ask({ op: 'tree', board, id });
