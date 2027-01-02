import { ElementMode, Outcome, Seen, ShowAction, ShowKind, ShowSource, type Reached, type Seeing, type SeenLayout, type ShowRequest, type ShowStep, type StepResult } from '../agents/show-steps';
import { ai } from './ai-state.svelte';
import { arranged } from './chat-panels';
import { chatPanels } from './chat-panels-state.svelte';
import { openChats } from './open-chats.svelte';
import { joinGroup } from './chat-rail.svelte';
import type { BarItem } from '../agents/top-bar';
import { FileKind, fileKindOf } from '../file-kind';
import { ToHost, ToView } from '../messages';
import { NO_PAGES, kindShown } from './app-state.svelte';
import { nameOf } from './artifact-view';
import { boardTitleOf, frameKey } from './board-tab';
import { boards, whenRead } from './boards-state.svelte';
import { SideTab } from './chat-layout';
import { DataKind } from './data-mode';
import { light } from './flow-light.svelte';
import { fromHost, toHost } from './host';
import { showStrip } from './layers-strip.svelte';
import { viewKey } from './own-views';
import { ChatSide, Drop, fits, groupOf, hasRoom, joined, openGroup, openViews, scattered, separated, sizedTo, tabsOf, withChat, type Layout, type Room, type Spot } from './pane-layout';
import { playNav } from './play-nav.svelte';
import type { Entry, Tab } from './tab-bar';
import { changeBar, topBar } from './top-bar.svelte';
import { decide, MoveSetting, Say, tabRoom, TabRoom, type Moment } from './view-manners';

export type ViewDriver = {
  tabs: () => Tab[];
  active: () => string;
  layout: () => Layout;
  room: () => Room;
  live: (id: string) => boolean;
  arrange: (next: Layout) => void;
  open: (kind: SideTab, entry: Entry | null, spot?: Spot) => Promise<void>;
  activate: (id: string) => void;
  close: (id: string) => void;
  device: (size: string) => void;
  theme: (name: string) => void;
  language: (code: string) => void;
  outline: (route: string, selector: string, size: string | null, ms: number) => Promise<Reached | null>;
  select: (route: string, selector: string, size: string | null) => Promise<Reached | null>;
  compare?: () => Promise<boolean>;
  known?: (route: string) => boolean;
  play: () => void;
  facts: () => { page: string | null; device: string | null; theme: string | null; language: string | null; selection: string | null };
};

type Before = { active: string; layout: Layout; bar: BarItem[]; device: string | null; theme: string | null; language: string | null; camera: (() => void) | null };

export const view = $state<{ offer: { text: string; request: ShowRequest } | null; back: string | null; fresh: string[]; setting: MoveSetting; live: boolean }>({ offer: null, back: null, fresh: [], setting: MoveSetting.Asked, live: false });

const SETTING_KEY = 'feega.show.move.v1';
const BACK_MS = 8000;
const ELEMENT_WAIT_MS = 3000;
const OUTLINE_MS = 4000;

const REACH_MS = 2000;
const within = (wait: Promise<Reached | null>): Promise<Reached | null> => Promise.race([wait, new Promise<null>((resolve) => setTimeout(() => resolve(null), ELEMENT_WAIT_MS + REACH_MS))]);
const SAME_TURN_MS = 1000;
const KIND_TAB: Record<ShowKind, SideTab | null> = {
  [ShowKind.Page]: SideTab.Page,
  [ShowKind.Board]: SideTab.Boards,
  [ShowKind.View]: SideTab.Data,
  [ShowKind.Table]: SideTab.Data,
  [ShowKind.Flow]: SideTab.Map,
  [ShowKind.DesignSystem]: SideTab.DesignSystem,
  [ShowKind.Changes]: SideTab.Changes,
  [ShowKind.Document]: SideTab.Document,
  [ShowKind.Compare]: null
};
const OWN_KIND: Partial<Record<ShowKind, DataKind>> = { [ShowKind.View]: DataKind.View, [ShowKind.Table]: DataKind.Table };

let driver: ViewDriver | null = null;
let before: Before | null = null;
let backTimer: ReturnType<typeof setTimeout> | undefined;
let mine: string[] = [];
let openedThisTurn = 0;
let turnAt = 0;
const at = { typing: 0, moved: 0 };
let dragging = false;

const ago = (stamp: number) => (stamp === 0 ? null : Date.now() - stamp);

const editable = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;

  return !!element && (element.isContentEditable || ['INPUT', 'TEXTAREA'].includes(element.tagName));
};

const moment = (askedAgoMs: number | null): Moment => ({
  typingAgoMs: ago(at.typing),
  movedAgoMs: ago(at.moved),
  askedAgoMs,
  dragging,
  playing: playNav.active,
  handEditing: !!document.activeElement && (document.activeElement as HTMLElement).isContentEditable === true
});

function listen() {
  window.addEventListener(
    'keydown',
    (event) => {
      editable(event.target) && (at.typing = Date.now());
      (event.metaKey || event.ctrlKey) && event.key === '[' && view.back !== null && (event.preventDefault(), goBack());
    },
    true
  );
  window.addEventListener(
    'pointerdown',
    (event) => {
      dragging = true;
      const tab = driver?.active();
      tab && view.fresh.includes(tab) && (event.target as HTMLElement | null)?.closest('.view') && (view.fresh = view.fresh.filter((id) => id !== tab));
    },
    true
  );
  const release = () => (dragging = false);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('wheel', () => (at.moved = Date.now()), { capture: true, passive: true });
  window.addEventListener('pointermove', (event) => event.buttons > 0 && (at.moved = Date.now()), true);
}

function readSetting() {
  try {
    const kept = localStorage.getItem(SETTING_KEY);
    kept && Object.values(MoveSetting).includes(kept as MoveSetting) && (view.setting = kept as MoveSetting);
  } catch {
    return;
  }
}

export function chooseSetting(next: MoveSetting) {
  view.setting = next;
  try {
    localStorage.setItem(SETTING_KEY, next);
  } catch {
    return;
  }
}

const percent = (share: number): number => Math.round(share * 100);

function layoutSeen({ layout, room, live }: ViewDriver): SeenLayout {
  const now = layout();

  return {
    chat: now.chat,
    open: openGroup(now)?.id ?? now.shown,
    groups: now.groups.map(({ id, columns }) => ({ id, columns: columns.map((column) => ({ share: percent(column.size), views: column.panes.map((pane) => ({ tab: pane.tab, share: percent(pane.size), live: live(pane.tab) })) })) })),
    oneAtATime: !fits(openViews(now), room())
  };
}

export function seeing(): Seeing | null {
  if (!driver) {
    return null;
  }
  const busy = decide({ source: ShowSource.Feego, setting: MoveSetting.Always, moment: moment(null) }) === Say.Offer;

  return {
    tabs: driver.tabs().map((tab) => ({ id: tab.id, kind: tab.kind, title: tab.title, mine: mine.includes(tab.id) })),
    active: driver.active(),
    layout: layoutSeen(driver),
    bar: topBar.items,
    ...driver.facts(),
    busy
  };
}

const boardKeyOf = ({ target, frame }: ShowStep): string | null => (target ? (frame ? frameKey(target, frame) : target) : null);

async function boardProblem(step: ShowStep): Promise<string | null> {
  const key = boardKeyOf(step);
  if (step.frame && !key) {
    return 'give the board id in target, with frame';
  }
  if (key === null || (await whenRead(() => boardTitleOf(boards.list, key))) !== null) {
    return null;
  }

  return step.frame ? `no frame ${step.frame} on the board ${step.target}: give the id of a frame, image, app view or component` : `no board ${step.target} in this project`;
}

function entryOf(step: ShowStep): Entry | null {
  const target = step.target;
  if (!step.kind || !target) {
    return null;
  }
  if (step.kind === ShowKind.Document) {
    return { key: target, label: nameOf(target) };
  }
  if (step.kind === ShowKind.Board) {
    const key = boardKeyOf(step)!;

    return { key, label: boardTitleOf(boards.list, key) ?? target };
  }
  const own = OWN_KIND[step.kind];

  return { key: own ? viewKey(own, target) : target, label: target };
}

async function openStep(step: ShowStep, spot?: Spot): Promise<string | null> {
  const kind = step.kind ? KIND_TAB[step.kind] : null;
  if (!driver || !kind) {
    return null;
  }
  const had = driver.tabs().map((tab) => tab.id);
  const reusable = mine.filter((id) => driver!.tabs().some((tab) => tab.id === id)).at(-1);
  !spot && tabRoom(openedThisTurn) === TabRoom.Reuse && reusable && driver.close(reusable);
  await driver.open(kind, entryOf(step), spot);
  const added = driver.tabs().filter((tab) => !had.includes(tab.id));
  added.forEach((tab) => {
    mine = [...mine, tab.id];
    view.fresh = [...view.fresh, tab.id];
    openedThisTurn += 1;
  });
  step.language && driver.language(step.language);

  return added[0]?.id ?? driver.active();
}

const done = (action: ShowAction, note?: string): StepResult => ({ action, outcome: Outcome.Done, ...(note && { note }) });
const no = (action: ShowAction, note: string): StepResult => ({ action, outcome: Outcome.NotPossible, note });

const CHAT_SIDES: string[] = Object.values(ChatSide);
const ALREADY_OPEN = 'that chat is already open, it is in front';
const LONE_CANVAS = 'it is placed, but only one page or board is live at a time: the other shows a button to bring it back';

function arrangeChat(step: ShowStep): StepResult {
  const { layout, problem } = arranged(chatPanels.layout, ai.chats, step, chatPanels.held);
  if (problem) {
    return no(step.action, problem);
  }
  const added = layout.panels.find((panel) => !chatPanels.layout.panels.some((one) => one.chat === panel.chat));
  if (added && openChats.bring(added.chat, null)) {
    return done(step.action, ALREADY_OPEN);
  }
  chatPanels.set(layout);
  added && joinGroup(added.chat, chatPanels.main);

  return done(step.action);
}

function moveChat(step: ShowStep, driver: ViewDriver): StepResult {
  const { action, value } = step;
  if (step.target) {
    return arrangeChat(step);
  }
  if (!value || !CHAT_SIDES.includes(value)) {
    return no(action, `give left or right in value`);
  }
  driver.arrange(withChat(driver.layout(), value as ChatSide));

  return done(action);
}

const known = (driver: ViewDriver, tab: string): boolean => driver.tabs().some((one) => one.id === tab);

function separateViews({ action, target }: ShowStep, driver: ViewDriver): StepResult {
  const now = driver.layout();
  const group = now.groups.find((one) => one.id === target) ?? (target ? null : openGroup(now));
  if (group) {
    driver.arrange(scattered(now, group.id));
    return done(action);
  }
  if (!target || !groupOf(now, target)) {
    return no(action, target ? `${target} is not in a group: give a tab or group id from now` : 'the open tab is not a group');
  }
  driver.arrange(separated(now, target));

  return done(action);
}

function bringForward({ action, target }: ShowStep, driver: ViewDriver): StepResult {
  const tab = driver.layout().groups.find((one) => one.id === target)?.focus ?? target;
  if (!tab || !known(driver, tab)) {
    return no(action, 'give the kind to open, or the id of an open tab or group in target');
  }
  driver.activate(tab);

  return done(action);
}

async function placeView(step: ShowStep, driver: ViewDriver): Promise<StepResult> {
  const { action, kind, target, where = Drop.Right, share } = step;
  const now = driver.layout();
  const beside = step.beside ?? driver.active();
  if (!known(driver, beside)) {
    return no(action, `no tab ${beside}: give a tab id from now in beside`);
  }
  if (!kind && (!target || !known(driver, target) || target === beside)) {
    return no(action, 'give the id of another open tab in target, or a kind to open');
  }
  const spot: Spot = { beside, drop: where };
  if (!hasRoom(now, spot, driver.room(), kind ? undefined : target)) {
    return no(action, 'the window has no room for one more view there');
  }
  const id = kind ? await openStep(step, spot) : target!;
  kind || driver.arrange(joined(now, target!, beside, where));
  share && id && driver.arrange(sizedTo(driver.layout(), id, share / 100));
  const waiting = tabsOf(openViews(driver.layout())).some((tab) => !driver.live(tab));

  return done(action, waiting ? LONE_CANVAS : undefined);
}

const sideSpot = ({ layout, room }: ViewDriver, tab: string): Spot => {
  const right = { beside: tab, drop: Drop.Right };

  return hasRoom(layout(), right, room()) ? right : { beside: tab, drop: Drop.Below };
};

const PANELS: Record<string, (on: boolean) => void> = { layers: showStrip };

async function run(step: ShowStep): Promise<StepResult> {
  const action = step.action;
  if (!driver) {
    return no(action, 'the editor is not ready');
  }
  const opens = step.kind ? KIND_TAB[step.kind] : null;
  const missing = action === ShowAction.Open || action === ShowAction.Side || (action === ShowAction.Focus && step.kind !== undefined) || (action === ShowAction.Place && step.kind !== undefined);
  if (missing && step.kind === ShowKind.Compare) {
    return driver.compare && (await driver.compare()) ? done(action) : no(action, 'there is nothing to compare: the page has no earlier version in this editor');
  }
  if (missing && !opens) {
    return no(action, 'give the kind to open');
  }
  if (missing && opens && !kindShown(opens)) {
    return no(action, NO_PAGES);
  }
  if (missing && step.kind === ShowKind.Document && (!step.target || fileKindOf(step.target) !== FileKind.Markdown)) {
    return no(action, 'give the path of a Markdown file in target');
  }
  if (missing && step.kind === ShowKind.Page && step.target && driver.known && !driver.known(step.target)) {
    return no(action, `no page ${step.target} in this project`);
  }
  const noBoard = missing && step.kind === ShowKind.Board ? await boardProblem(step) : null;
  if (noBoard) {
    return no(action, noBoard);
  }
  const actions: Record<ShowAction, () => Promise<StepResult> | StepResult> = {
    [ShowAction.Open]: async () => {
      await openStep(step);
      step.kind === ShowKind.Flow && step.target && (light.slug = step.target);

      return done(action);
    },
    [ShowAction.Focus]: async () => (step.kind ? ((await openStep(step)), done(action)) : bringForward(step, driver!)),
    [ShowAction.Side]: async () => {
      const keep = driver!.active();
      const id = await openStep(step, sideSpot(driver!, keep));

      return id && id !== keep ? done(action) : no(action, 'it is the tab already shown, so there is nothing to put beside');
    },
    [ShowAction.Element]: async () => {
      const route = step.route ?? driver!.facts().page ?? '/';
      const card = step.value ?? driver!.facts().device;
      const shown = step.mode === ElementMode.Select ? await within(driver!.select(route, step.selector ?? '', card)) : await within(driver!.outline(route, step.selector ?? '', card, OUTLINE_MS));

      if (!shown) {
        return no(action, `could not find ${step.selector} in the page shown (${route}) within ${ELEMENT_WAIT_MS / 1000} s`);
      }
      before && (before.camera ??= shown.undo);

      return shown.seen === Seen.Shown ? done(action) : { action, outcome: Outcome.Done, note: 'outlined but out of sight, the person cannot see it yet' };
    },
    [ShowAction.Device]: () => (step.value ? (driver!.device(step.value), done(action)) : no(action, 'give the device in value')),
    [ShowAction.Theme]: () => (step.value ? (driver!.theme(step.value), done(action)) : no(action, 'give the theme in value')),
    [ShowAction.Language]: () => {
      const code = step.value ?? step.language;

      return code ? (driver!.language(code), done(action)) : no(action, 'give the language code in value');
    },
    [ShowAction.Play]: () => (driver!.play(), done(action)),
    [ShowAction.Stop]: () => (playNav.active ? (driver!.play(), done(action)) : no(action, 'the page is not playing')),
    [ShowAction.Panel]: () => {
      const toggle = PANELS[step.value ?? ''];

      return toggle ? (toggle(step.on ?? true), done(action)) : no(action, `unknown panel, use one of: ${Object.keys(PANELS).join(', ')}`);
    },
    [ShowAction.Chat]: () => moveChat(step, driver!),
    [ShowAction.Place]: () => placeView(step, driver!),
    [ShowAction.Separate]: () => separateViews(step, driver!),
    [ShowAction.Bar]: () => {
      const problem = changeBar(step.bar);

      return problem ? no(action, problem) : done(action);
    },
    [ShowAction.Close]: () => (step.target && mine.includes(step.target) ? (driver!.close(step.target), done(action)) : no(action, 'only a tab your agent opened can be closed')),
    [ShowAction.Present]: () => no(action, 'drawn by the editor host'),
    [ShowAction.Now]: () => done(action)
  };

  return actions[action]();
}

const onlyBar = (request: ShowRequest) => request.steps.every((step) => step.action === ShowAction.Bar);

async function apply(request: ShowRequest): Promise<StepResult[]> {
  if (!driver) {
    return [];
  }
  const now = driver.facts();
  before = { active: driver.active(), layout: driver.layout(), bar: topBar.items, device: now.device, theme: now.theme, language: now.language, camera: null };
  const stamp = request.askedAgoMs === null ? 0 : Date.now() - request.askedAgoMs;
  Math.abs(stamp - turnAt) > SAME_TURN_MS && ((turnAt = stamp), (openedThisTurn = 0));
  const results: StepResult[] = [];
  for (const step of request.steps) {
    results.push(await run(step));
  }
  const barMoved = topBar.items !== before.bar;
  barMoved && (topBar.before = before.bar);
  view.back = !onlyBar(request) ? 'back to where I was' : barMoved ? 'undo the change to the top bar' : null;
  clearTimeout(backTimer);
  backTimer = setTimeout(() => (view.back = null), BACK_MS);

  return results;
}

export async function showSteps(steps: ShowStep[]): Promise<string | null> {
  const kept = { mine, fresh: view.fresh };
  openedThisTurn = 0;
  const results = await apply({ id: '', steps, why: '', source: ShowSource.Feego, askedAgoMs: null });
  mine = kept.mine;
  view.fresh = kept.fresh;

  return results.find((one) => one.outcome === Outcome.NotPossible)?.note ?? null;
}

const NOW: Partial<Record<ShowAction, (now: Seeing) => string | null>> = {
  [ShowAction.Chat]: (now) => now.layout.chat,
  [ShowAction.Device]: (now) => now.device,
  [ShowAction.Theme]: (now) => now.theme,
  [ShowAction.Language]: (now) => now.language
};

export function isNow(steps: ShowStep[]): boolean | null {
  const read = steps.length === 1 ? NOW[steps[0].action] : undefined;
  const now = read && seeing();

  return now ? read(now)?.toLowerCase() === (steps[0].value ?? steps[0].language)?.toLowerCase() : null;
}

export function goBack() {
  if (!driver || !before) {
    return;
  }
  const back = before;
  before = null;
  view.back = null;
  topBar.items !== back.bar && ((topBar.items = back.bar), (topBar.before = null));
  driver.arrange(back.layout);
  driver.tabs().some((tab) => tab.id === back.active) && driver.activate(back.active);
  const now = driver.facts();
  back.device && back.device !== now.device && driver.device(back.device);
  back.theme && back.theme !== now.theme && driver.theme(back.theme);
  back.language && back.language !== now.language && driver.language(back.language);
  back.camera?.();
}

export function openDocument(path: string): boolean {
  void driver?.open(SideTab.Document, { key: path, label: nameOf(path) });

  return driver !== null;
}

export const acceptOffer = () => {
  const offer = view.offer;
  view.offer = null;
  offer && void apply(offer.request);
};

export const dismissOffer = () => (view.offer = null);

export function wordsOf(request: ShowRequest): string {
  const first = request.steps.find((step) => step.target || step.value || step.kind);
  const frame = first?.frame ? boardTitleOf(boards.list, boardKeyOf(first)) : null;

  return request.why || frame || [first?.kind, first?.target ?? first?.value].filter(Boolean).join(' ') || 'something';
}

async function offerOf(step: ShowStep): Promise<StepResult> {
  const problem = step.frame ? await boardProblem(step) : null;

  return problem ? no(step.action, problem) : { action: step.action, outcome: Outcome.Offered, note: 'offered with a button, not shown: the person is busy or the move needs their ok' };
}

async function heard(request: ShowRequest) {
  if (!driver) {
    return;
  }
  const say = decide({ source: request.source, setting: view.setting, moment: moment(request.askedAgoMs) });
  if (say === Say.Move || onlyBar(request)) {
    const results = await apply(request);
    tell();
    toHost({ kind: ToHost.ShowResult, id: request.id, results });
    return;
  }
  const results = await Promise.all(request.steps.map(offerOf));
  results.some((one) => one.outcome === Outcome.Offered) && (view.offer = { text: wordsOf(request), request });
  toHost({ kind: ToHost.ShowResult, id: request.id, results });
}

let sent = '';

function tell() {
  const now = seeing();
  const text = JSON.stringify(now);
  if (now && text !== sent) {
    sent = text;
    toHost({ kind: ToHost.Seeing, seeing: now });
  }
}

export function mountShow(next: ViewDriver) {
  const first = driver === null;
  driver = next;
  view.live = true;
  if (!first) {
    return;
  }
  readSetting();
  listen();
  fromHost((message) => message.kind === ToView.Show && void heard(message.request));
  $effect.root(() => {
    $effect(tell);
  });
}
