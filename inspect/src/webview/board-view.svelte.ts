import { guarded } from '../page-effects';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { serializeView, type ViewState, type ViewStep } from '../../../packages/boards/src/view';
import { replayView, type Driver } from '../../../packages/boards/src/view-replay';
import type { ViewEntry } from '../host/board-views-cache';
import { BRIDGE_READY, RECORD, STEP, TREE, TREE_RESULT, ToHost, type LayerNode } from '../messages';
import { toHost } from './host';
import { Load, answered, unanswered, type ItemTree } from './board-tree';
import { setViewTree, trees } from './board-tree.svelte';
import { REPLAYING, Phase, runOf, stepOf, unreachable, viewOf, viewUrlOf, type Run } from './board-view';
import { boardOf, checkpoint, writeContent } from './boards-state.svelte';
import { insideFrameOf } from './board-inside';
import { originOfFrame, replayOnFrame, shotOf } from './canvas-shot';

const STEP_TIMEOUT_MS = 12000;
const SCROLL_TIMEOUT_MS = 12000;

const PROBE_TIMEOUT_MS = 4000;

const TREE_TIMEOUT_MS = 8000;
const TREE_ATTEMPTS = 3;
const LOAD_TIMEOUT_MS = 20000;
const BACKGROUND_DELAY_MS = 1500;

const BACKGROUND_PARALLEL = 1;
const SETTLE_POLL_MS = 250;
const SETTLED = new Set([Phase.Ready, Phase.Held, Phase.Failed, Phase.Outdated]);

const settle = (frame: HTMLIFrameElement) => replayOnFrame(frame, { kind: 'restore', scroll: 0, inner: [] }, PROBE_TIMEOUT_MS);

export const views = $state({ runs: {} as Record<string, Run>, using: null as string | null, reload: {} as Record<string, number>, stale: null as { keys: string[] } | null, serverDown: false, drafts: {} as Record<string, ViewStep[]> });

const RECOVERY_ROUNDS = 3;
const RECOVERY_WAIT_MS = 4000;

const failedIn = (board: Board): Item[] => board.items.filter((item) => item.kind === ItemKind.View && trees[board.id]?.[item.id]?.load === Load.Failed);

export async function returned(board: Board, base: string | null) {
  if (!views.serverDown) {
    return;
  }
  views.serverDown = false;
  for (const item of board.items) {
    delete views.runs[item.id];
    bump(item.id);
  }
  for (let round = 0; round < RECOVERY_ROUNDS; round++) {
    await new Promise((done) => setTimeout(done, RECOVERY_WAIT_MS));
    for (const item of failedIn(board)) {
      await retryTree(board, item.id, base);
    }
    if (failedIn(board).length === 0) {
      return;
    }
  }
}

export const remembered = $state<Record<string, ViewEntry>>({});

const memoryKey = (board: string, id: string) => `${board}|${id}`;

export function adoptViews(board: string, entries: ViewEntry[]) {
  for (const entry of entries) {
    remembered[memoryKey(board, entry.id)] = entry;
    entry.tree && !trees[board]?.[entry.id] && setViewTree(board, entry.id, { load: Load.Ready, rows: entry.tree, stamp: entry.stamp ?? '', reason: '' });
  }
}

export const rememberedPicture = (board: string, item: Item): string | null => {
  const entry = remembered[memoryKey(board, item.id)];

  return entry?.content === item.content ? (entry.image ?? null) : null;
};

export function rememberPicture(board: string, item: Item, image: string) {
  toHost({ kind: ToHost.BoardViewsSave, entry: { board, id: item.id, content: item.content, image } });
}

export const ownContent = new Set<string>();

const approved = new Map<string, Set<number>>();
const played = new WeakSet<HTMLIFrameElement>();
const loading = new Set<string>();
const hearing = new Map<string, () => void>();

const approvedOf = (id: string): Set<number> => approved.get(id) ?? new Set();

const driverOf = (frame: HTMLIFrameElement): Driver => ({
  act: async (step) => ({ ok: (await replayOnFrame(frame, { kind: step.kind, src: step.src, name: step.name, nth: step.nth, value: step.value, selector: step.selector, text: step.name }, STEP_TIMEOUT_MS)).ok }),
  scroll: async (top, inner, to) => (await replayOnFrame(frame, { kind: 'restore', scroll: top, inner, text: to }, SCROLL_TIMEOUT_MS)).ok
});


function heardTree(frame: HTMLIFrameElement): Promise<LayerNode[] | null> {
  const win = frame.contentWindow;
  const origin = originOfFrame(frame);
  if (!win || !origin) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const done = (rows: LayerNode[] | null) => (clearTimeout(timer), window.removeEventListener('message', heard), resolve(rows));
    const heard = (event: MessageEvent) => event.source === win && event.data?.type === TREE_RESULT && done(event.data.tree);
    const timer = setTimeout(() => done(null), TREE_TIMEOUT_MS);

    window.addEventListener('message', heard);
    win.postMessage({ type: TREE, once: true }, origin);
  });
}

async function readTree(board: string, id: string, frame: HTMLIFrameElement) {
  if (views.serverDown) {
    return;
  }
  const rows = await answered(() => heardTree(frame), TREE_ATTEMPTS);
  const next: ItemTree = rows ? { load: Load.Ready, rows, stamp: String(Date.now()), reason: '' } : unanswered(trees[board]?.[id]);
  setViewTree(board, id, next);
  const item = boardOf(board)?.items.find((one) => one.id === id)?.content;
  rows && item !== undefined && toHost({ kind: ToHost.BoardViewsSave, entry: { board, id, content: item, tree: rows, stamp: next.stamp } });
}

const movesPage = ({ steps, scroll }: ViewState): boolean => steps.length > 0 || scroll.top > 0 || scroll.inner.length > 0 || scroll.to !== undefined;

export async function play(board: string, item: Item, frame: HTMLIFrameElement): Promise<void> {
  const state = viewOf(item);
  if (!state || views.serverDown) {
    return;
  }
  views.runs[item.id] = REPLAYING;
  const probe = await settle(frame);
  if (probe.error) {
    views.runs[item.id] = unreachable(state);
    return;
  }
  const result = await replayView(state, driverOf(frame), approvedOf(item.id));
  const run = runOf(result, state);
  views.runs[item.id] = run;
  run.phase === Phase.Ready && movesPage(state) && (views.stale = { keys: [item.id] });
  await readTree(board, item.id, frame);
}

export function painted(board: string, item: Item, frame: HTMLIFrameElement) {
  if (item.kind !== ItemKind.View || played.has(frame) || views.using === item.id) {
    return;
  }
  played.add(frame);
  void play(board, item, frame);
}

const bump = (id: string) => (views.reload[id] = (views.reload[id] ?? 0) + 1);

export function reset(id: string) {
  approved.delete(id);
  views.drafts[id] = [];
  views.using === id && stopUsing(id);
  delete views.runs[id];
  bump(id);
}

export function runHeld(id: string) {
  const run = views.runs[id];
  if (run?.phase !== Phase.Held) {
    return;
  }
  approved.set(id, new Set([...approvedOf(id), run.index]));
  delete views.runs[id];
  bump(id);
}

const record = (frame: HTMLIFrameElement, on: boolean) => {
  const origin = originOfFrame(frame);
  origin && frame.contentWindow?.postMessage({ type: RECORD, on }, origin);
};

export function startUsing(item: Item) {
  const frame = insideFrameOf(item.id);
  const state = viewOf(item);
  if (!frame || !state || views.runs[item.id]?.phase !== Phase.Ready) {
    return;
  }
  views.using = item.id;
  views.drafts[item.id] = [...state.steps];
  record(frame, true);
  const win = frame.contentWindow;
  const heard = (event: MessageEvent) => {
    if (event.source !== win) {
      return;
    }
    event.data?.type === BRIDGE_READY && record(frame, true);
    event.data?.type === STEP && views.drafts[item.id].push(stepOf(event.data.step));
  };
  window.addEventListener('message', heard);
  hearing.set(item.id, () => window.removeEventListener('message', heard));
}

export const startPlaying = (id: string) => {
  views.using = id;
};

export const restart = (id: string) => bump(id);

export function stopUsing(id: string) {
  const frame = insideFrameOf(id);
  frame && record(frame, false);
  hearing.get(id)?.();
  hearing.delete(id);
  views.using === id && (views.using = null);
}

export async function saveState(board: string, item: Item) {
  const frame = insideFrameOf(item.id);
  const state = viewOf(item);
  if (!frame || !state) {
    return;
  }
  const where = await replayOnFrame(frame, { kind: 'scrolls' }, SCROLL_TIMEOUT_MS);
  const next: ViewState = { ...state, scroll: { top: where.scrollY ?? 0, inner: where.inner ?? [] }, steps: [...(views.drafts[item.id] ?? state.steps)] };
  const content = serializeView(next);
  ownContent.add(content);
  checkpoint(board);
  writeContent(board, item.id, content);
  views.stale = { keys: [item.id] };
}

const rowsOf = (id: string, board: string): ItemTree | undefined => trees[board]?.[id];

async function background(board: string, item: Item, base: string, force: boolean): Promise<void> {
  const url = viewUrlOf(base, item);
  const mine = rowsOf(item.id, board);
  if (!url || views.serverDown || loading.has(item.id) || (!force && mine?.load === Load.Ready)) {
    return;
  }
  loading.add(item.id);
  const frame = guarded(document.createElement('iframe'));
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${item.w}px;height:${item.h}px;visibility:hidden;border:0`;
  const ready = new Promise<boolean>((resolve) => {
    const heard = (event: MessageEvent) => event.source === frame.contentWindow && event.data?.type === BRIDGE_READY && done(true);
    const done = (ok: boolean) => (clearTimeout(timer), window.removeEventListener('message', heard), resolve(ok));
    const timer = setTimeout(() => done(false), LOAD_TIMEOUT_MS);
    window.addEventListener('message', heard);
  });
  frame.src = url;
  document.body.append(frame);
  try {
    if (await ready) {
      const state = viewOf(item)!;
      await settle(frame);
      await replayView(state, driverOf(frame), approvedOf(item.id));
      await readTree(board, item.id, frame);
    } else if (!views.serverDown) {
      setViewTree(board, item.id, { load: Load.Failed, rows: mine?.rows ?? [], stamp: '', reason: 'The page did not load' });
    }
  } finally {
    frame.remove();
    loading.delete(item.id);
  }
}

export async function loadViewTrees(board: Board, base: string | null, force = false): Promise<void> {
  const wanted = board.items.filter((item) => item.kind === ItemKind.View);
  if (!base || wanted.length === 0) {
    return;
  }
  await new Promise((done) => setTimeout(done, force ? 0 : BACKGROUND_DELAY_MS));
  const queue = [...wanted];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      await background(board.id, item, base, force).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(BACKGROUND_PARALLEL, queue.length) }, worker));
}

export async function refreshViewTrees(board: Board, base: string | null) {
  const cold: Item[] = [];
  for (const item of board.items.filter((one) => one.kind === ItemKind.View)) {
    const frame = insideFrameOf(item.id);
    frame && frame.dataset.ready === 'true' ? await readTree(board.id, item.id, frame) : cold.push(item);
  }
  await loadViewTrees({ ...board, items: cold }, base, true);
}

const isWaiting = (board: string, id: string): boolean => trees[board]?.[id]?.load === Load.Loading && (trees[board][id].misses ?? 0) > 0;

export function woke(board: string, item: Item, frame: HTMLIFrameElement) {
  isWaiting(board, item.id) && void readTree(board, item.id, frame);
}

export const rereadWaiting = (board: Board, base: string | null) => refreshViewTrees({ ...board, items: board.items.filter((item) => isWaiting(board.id, item.id)) }, base);

export function retryTree(board: Board, id: string, base: string | null) {
  const item = board.items.find((one) => one.id === id);
  if (!item) {
    return Promise.resolve();
  }
  setViewTree(board.id, id, { load: Load.Loading, rows: trees[board.id]?.[id]?.rows ?? [], stamp: '', reason: '' });

  return refreshViewTrees({ ...board, items: [item] }, base);
}

export async function viewImage(item: Item): Promise<string | null> {
  const frame = insideFrameOf(item.id);
  if (!frame) {
    return null;
  }
  for (let waited = 0; waited < LOAD_TIMEOUT_MS && !SETTLED.has(views.runs[item.id]?.phase); waited += SETTLE_POLL_MS) {
    await new Promise((done) => setTimeout(done, SETTLE_POLL_MS));
  }

  return shotOf(frame);
}
