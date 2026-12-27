import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { Outcome, ShowAction, ShowKind, ShowSource } from '../agents/show-steps';
import { ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';

const host = vi.hoisted(() => ({ hear: (_: unknown) => undefined as unknown, toHost: vi.fn() }));
vi.mock('./host', async (original) => ({ ...(await original<typeof import('./host')>()), toHost: host.toHost, fromHost: (handle: (message: unknown) => unknown) => void (host.hear = handle) }));

import BoardCanvas from './BoardCanvas.svelte';
import { boardEntries } from './board-tab';
import { boards, connectBoards, heardBoards } from './boards-state.svelte';
import { SideTab } from './chat-layout';
import { liveProps } from './live-props.svelte';
import { newTab, type Entry } from './tab-bar';
import { ChatSide, oneView } from './pane-layout';
import { mountShow, type ViewDriver } from './view-actions.svelte';
import WorkTabs from './WorkTabs.svelte';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const frame = (id: string, name: string, x: number) => ({ id, name, kind: ItemKind.Frame, x, y: 0, w: 400, h: 500, author: null, source: `${id}.svelte`, content: '<div></div>' });
const posters = (): Board => ({ id: 'posters', title: 'Posters', items: [frame('launch', 'Launch', 0), frame('sale', 'Sale', 900), { ...frame('note', '', 0), kind: ItemKind.Text, source: 'note.txt', content: 'a note' }] });

let mounted: ReturnType<typeof mount> | null = null;

const show = (component: unknown, props: Record<string, unknown>) => {
  mounted = mount(component as never, { target: document.body, props: props as never });
  flushSync();
};

beforeEach(() => {
  connectBoards((message: HostMessage) => message.kind === ToHost.Boards && queueMicrotask(() => heardBoards(message.id, { ok: true, boards: [posters()] })));
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  host.toHost.mockClear();
});

const at = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid=${id}]`)];

const still = { layout: () => oneView(ChatSide.Left, ['home'], 'home'), room: () => ({ w: 1000, h: 800 }), live: () => true, arrange: () => undefined };

it('lets the agent open one frame of a board, and says so when the frame does not exist', async () => {
  const open = vi.fn(async () => undefined);
  mountShow({ tabs: () => [], active: () => 'home', ...still, open, facts: () => ({ page: '/', device: null, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = ['sale', 'lost', 'note'].map((one) => ({ action: ShowAction.Open, kind: ShowKind.Board, target: 'posters', frame: one }));
  host.hear({ kind: ToView.Show, request: { id: 'one', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult })), { timeout: 8000 });

  expect(open.mock.calls.map((call: unknown[]) => call.slice(0, 2))).toEqual([[SideTab.Boards, { key: 'posters/sale', label: 'Sale' }]]);
  const { results } = host.toHost.mock.calls.map(([message]) => message).find((message) => message.kind === ToHost.ShowResult);
  expect(results.map((one: { outcome: Outcome }) => one.outcome)).toEqual([Outcome.Done, Outcome.NotPossible, Outcome.NotPossible]);
}, 10_000);

it('lists the frames of a board under it in the plus menu', async () => {
  await vi.waitFor(() => expect(boards.loaded).toBe(true));
  const onopen = vi.fn();
  const page = newTab(SideTab.Page, '/', 'home');
  show(WorkTabs, { pieces: [], tabs: [page], active: page.id, wide: false, entries: (kind: SideTab): Entry[] | null => (kind === SideTab.Boards ? boardEntries(boards.list) : null), lists: () => null, recent: [], cansplit: () => false, splitId: null, onopen });

  at('tab-plus')[0].click();
  flushSync();
  document.querySelector<HTMLElement>('[data-testid=tab-kind][data-kind=boards]')!.click();
  flushSync();
  at('tab-group-toggle')[0].click();
  flushSync();
  at('tab-entry').find((row) => row.textContent?.includes('Sale'))!.click();

  expect(onopen).toHaveBeenCalledWith(SideTab.Boards, expect.objectContaining({ key: 'posters/sale', label: 'Sale' }));
});

it('draws only the frame of its tab and follows an edit of it', async () => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 800 });
  const props = liveProps({ pages: [], changed: null, board: posters(), only: 'sale', focus: null, base: null, picked: null, onpick: () => undefined, onlit: () => undefined, onexport: () => undefined, onedit: () => undefined, components: [], app: ServerState.Running });
  show(BoardCanvas, props);

  expect(at('board-item').map((one) => one.dataset.item)).toEqual(['sale']);
  expect(at('label-name').map((one) => one.textContent)).toEqual(['Sale']);

  props.board = { ...posters(), items: posters().items.map((one) => (one.id === 'sale' ? { ...one, name: 'Summer sale', w: 800 } : one)) };
  flushSync();

  expect(at('label-name').map((one) => one.textContent)).toEqual(['Summer sale']);
  expect(at('board-item')[0].style.width).toBe('800px');
});
