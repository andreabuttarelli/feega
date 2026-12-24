import { ElementMode, ShowAction, ShowKind, ShowSource, type Seeing, type ShowRequest, type ShowStep } from '../agents/show-steps';
import { ToHost, ToView } from '../messages';
import { SideTab } from './chat-layout';
import { DataKind } from './data-mode';
import { fromHost, toHost } from './host';
import { viewKey } from './own-views';
import { playNav } from './play-nav.svelte';
import type { Entry, Tab } from './tab-bar';
import { decide, MoveSetting, Say, tabRoom, TabRoom, type Moment } from './view-manners';

export type ViewDriver = {
  tabs: () => Tab[];
  active: () => string;
  beside: () => string | null;
  open: (kind: SideTab, entry: Entry | null) => Promise<void>;
  activate: (id: string) => void;
  split: (id: string | null) => void;
  close: (id: string) => void;
  device: (size: string) => void;
  theme: (name: string) => void;
  language: (code: string) => void;
  outline: (route: string, selector: string, label: string) => void;
  play: () => void;
  facts: () => { page: string | null; device: string | null; theme: string | null; language: string | null; selection: string | null };
};

type Before = { active: string; beside: string | null; device: string | null; theme: string | null; language: string | null };

export const view = $state<{ offer: { text: string; request: ShowRequest } | null; back: string | null; fresh: string[]; setting: MoveSetting }>({ offer: null, back: null, fresh: [], setting: MoveSetting.Asked });

const SETTING_KEY = 'feega.show.move.v1';
const BACK_MS = 8000;
const KIND_TAB: Record<ShowKind, SideTab | null> = {
  [ShowKind.Page]: SideTab.Page,
  [ShowKind.Board]: SideTab.Boards,
  [ShowKind.View]: SideTab.Data,
  [ShowKind.Table]: SideTab.Data,
  [ShowKind.Flow]: SideTab.Map,
  [ShowKind.DesignSystem]: SideTab.DesignSystem,
  [ShowKind.Changes]: SideTab.Changes,
  [ShowKind.Compare]: null
};
const OWN_KIND: Partial<Record<ShowKind, DataKind>> = { [ShowKind.View]: DataKind.View, [ShowKind.Table]: DataKind.Table };

let driver: ViewDriver | null = null;
let before: Before | null = null;
let backTimer: ReturnType<typeof setTimeout> | undefined;
let mine: string[] = [];
let openedThisTurn = 0;
let turnAskedAt = 0;
let applying = false;
const at = { typing: 0, moved: 0, asked: 0 };
let dragging = false;

const ago = (stamp: number) => (stamp === 0 ? null : Date.now() - stamp);

const editable = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;

  return !!element && (element.isContentEditable || ['INPUT', 'TEXTAREA'].includes(element.tagName));
};

const moment = (): Moment => ({
  typingAgoMs: ago(at.typing),
  movedAgoMs: ago(at.moved),
  askedAgoMs: ago(at.asked),
  dragging,
  playing: playNav.active,
  handEditing: !!document.activeElement && (document.activeElement as HTMLElement).isContentEditable === true
});

function listen() {
  window.addEventListener(
    'keydown',
    (event) => {
      editable(event.target) && (at.typing = Date.now());
      const sends = event.key === 'Enter' && !event.shiftKey && (event.target as HTMLElement | null)?.tagName === 'TEXTAREA';
      sends && (at.asked = Date.now());
      (event.metaKey || event.ctrlKey) && event.key === '[' && view.back !== null && (event.preventDefault(), goBack());
    },
    true
  );
  window.addEventListener(
    'pointerdown',
    (event) => {
      dragging = true;
      (event.target as HTMLElement | null)?.closest('[data-testid=ai-send]') && (at.asked = Date.now());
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

export function seeing(): Seeing | null {
  if (!driver) {
    return null;
  }
  const now = driver.facts();
  const busy = decide({ source: ShowSource.Feego, setting: MoveSetting.Always, moment: moment() }) === Say.Offer;

  return {
    tabs: driver.tabs().map((tab) => ({ id: tab.id, kind: tab.kind, title: tab.title, mine: mine.includes(tab.id) })),
    active: driver.active(),
    beside: driver.beside(),
    ...now,
    busy
  };
}

function entryOf(step: ShowStep): Entry | null {
  const target = step.target;
  if (!step.kind || !target) {
    return null;
  }
  const own = OWN_KIND[step.kind];

  return { key: own ? viewKey(own, target) : target, label: target };
}

async function openStep(step: ShowStep): Promise<string | null> {
  const kind = step.kind ? KIND_TAB[step.kind] : null;
  if (!driver || !kind) {
    return null;
  }
  const had = driver.tabs().map((tab) => tab.id);
  if (turnAskedAt !== at.asked) {
    turnAskedAt = at.asked;
    openedThisTurn = 0;
  }
  const room = tabRoom(openedThisTurn);
  const reusable = mine.filter((id) => driver!.tabs().some((tab) => tab.id === id)).at(-1);
  room === TabRoom.Reuse && reusable && driver.close(reusable);
  await driver.open(kind, entryOf(step));
  const added = driver.tabs().find((tab) => !had.includes(tab.id) || tab.id === driver!.active());
  const fresh = driver.tabs().filter((tab) => !had.includes(tab.id));
  fresh.forEach((tab) => {
    mine = [...mine, tab.id];
    view.fresh = [...view.fresh, tab.id];
    openedThisTurn += 1;
  });
  step.language && driver.language(step.language);

  return added?.id ?? driver.active();
}

async function run(step: ShowStep) {
  if (!driver) {
    return;
  }
  const actions: Record<ShowAction, () => Promise<void> | void> = {
    [ShowAction.Open]: async () => void (await openStep(step)),
    [ShowAction.Focus]: async () => void (await openStep(step)),
    [ShowAction.Side]: async () => {
      const keep = driver!.active();
      const id = await openStep(step);
      driver!.activate(keep);
      id && id !== keep && driver!.split(id);
    },
    [ShowAction.Element]: () => driver!.outline(step.route ?? driver!.facts().page ?? '/', step.selector ?? '', step.label ?? (step.mode === ElementMode.Select ? 'selected' : 'look here')),
    [ShowAction.Device]: () => step.value && driver!.device(step.value),
    [ShowAction.Theme]: () => step.value && driver!.theme(step.value),
    [ShowAction.Language]: () => (step.value ?? step.language) && driver!.language((step.value ?? step.language)!),
    [ShowAction.Play]: () => driver!.play(),
    [ShowAction.Stop]: () => playNav.active && driver!.play(),
    [ShowAction.Panel]: () => undefined,
    [ShowAction.Close]: () => step.target && mine.includes(step.target) && driver!.close(step.target),
    [ShowAction.Now]: () => undefined
  };
  await actions[step.action]();
}

async function apply(request: ShowRequest) {
  if (!driver) {
    return;
  }
  const now = driver.facts();
  before = { active: driver.active(), beside: driver.beside(), device: now.device, theme: now.theme, language: now.language };
  applying = true;
  for (const step of request.steps) {
    await run(step);
  }
  applying = false;
  view.back = 'back to where I was';
  clearTimeout(backTimer);
  backTimer = setTimeout(() => (view.back = null), BACK_MS);
}

export function goBack() {
  if (!driver || !before) {
    return;
  }
  const back = before;
  before = null;
  view.back = null;
  driver.tabs().some((tab) => tab.id === back.active) && driver.activate(back.active);
  driver.split(back.beside);
  const now = driver.facts();
  back.device && back.device !== now.device && driver.device(back.device);
  back.theme && back.theme !== now.theme && driver.theme(back.theme);
  back.language && back.language !== now.language && driver.language(back.language);
}

export const acceptOffer = () => {
  const offer = view.offer;
  view.offer = null;
  offer && void apply(offer.request);
};

export const dismissOffer = () => (view.offer = null);

export function wordsOf(request: ShowRequest): string {
  const first = request.steps.find((step) => step.target || step.value || step.kind);

  return request.why || [first?.kind, first?.target ?? first?.value].filter(Boolean).join(' ') || 'something';
}

function heard(request: ShowRequest) {
  const asks = request.steps.every((step) => step.action === ShowAction.Now);
  if (asks || !driver) {
    return;
  }
  const say = decide({ source: request.source, setting: view.setting, moment: moment() });
  if (say === Say.Move) {
    void apply(request);
    return;
  }
  view.offer = { text: wordsOf(request), request };
}

export function mountShow(next: ViewDriver) {
  const first = driver === null;
  driver = next;
  if (!first) {
    return;
  }
  readSetting();
  listen();
  fromHost((message) => message.kind === ToView.Show && heard(message.request));
  let sent = '';
  $effect.root(() => {
    $effect(() => {
      const now = seeing();
      const text = JSON.stringify(now);
      if (now && text !== sent) {
        sent = text;
        toHost({ kind: ToHost.Seeing, seeing: now });
      }
    });
  });
}
