import type { InboxAskMessage, InboxRows } from '../../../inspect/src/host/peer/inbox-share';
import { session, WebContentsView, webFrameMain, type BrowserWindow, type WebContents } from 'electron';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ReachAt, Sidebar } from '../../../inspect/src/host/peer/desk-lines';
import type { SyncedRail } from '../../../inspect/src/webview/rail-sync';
import { dirKey } from '../../../inspect/src/host/chats/all-chats';
import { idleWatch, roomFor } from './behind';
import { inPreview, type Origins } from '../../../inspect/src/host/preview-headers';
import { projectRootAt } from './app-tree';
import { startCli, type CliOptions } from './cli-process';
import { electronShell } from './cli-electron';
import { type PidFile } from './pid-file';
import { OpenStep, openStep } from './open-plan';
import { ViewKind } from '../../../inspect/src/webview/views';
import { TAB_BAR_HEIGHT } from './platform';
import { FrameDecision, frameAfterFailure, frameDecision } from './frame-nav';
import { guardPages } from './page-guard';
import { clickWatch } from './click-watch';
import type { HeardClick } from './clicks-heard';
import { logFaults } from './editor-faults';
import { watchEditor, type Log } from './editor-watch';
import { Retry, retries } from './retries';
import { Channel, TabStatus, type TabInfo } from './types';
import { type Arrival, type Landing, type OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import type { DeskTabs, SeatRoom } from '../../../inspect/src/webview/project-menu';
import { boxIn, Front, oneShell } from './one-shell';
import { closeTabIn, viewsChanged } from './desk-tabs';
import type { FrontTarget } from './desk-filter';
import type { PlaceWindow } from './place';

export const CHROME_HEIGHT = TAB_BAR_HEIGHT;
const MAX_LOG_LINES = 200;
const VIEW_PRELOAD = join(__dirname, 'view-preload.cjs');
const OPAQUE_BACKGROUND = '#080808';
const CLEAR_BACKGROUND = '#00000000';
const PAINT_TIMEOUT_MS = 250;
const AFTER_TWO_FRAMES = 'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))';
const HOST_STOPPED = 'Feega stopped. Starting it again';
const HOST_KEEPS_STOPPING = 'Feega keeps stopping on this project. Your saved edits are in your files. Retry, or see why in the log.';
const EDITOR_CRASHED = 'The editor keeps closing by itself. Your saved edits are in your files. Retry to open it again.';
const HANDOVER_MS = 20_000;
const HANDED_OVER = `new Promise((done) => {
  window.dispatchEvent(new Event('online'));
  const look = () => (document.body?.getAttribute('data-host') === 'open' ? done() : setTimeout(look, 100));
  look();
})`;
const GONE = 'this folder is not there anymore.';
const CLOSED = 'the project was closed';
const EDITOR_READY = /editor ready on/;
const SPARE_AFTER_READY_MS = 2500;
const SPARE_AFTER_OPEN_MS = 15_000;
const ARRIVED_TIMEOUT_MS = 1200;
const FLUSH_TIMEOUT_MS = 600;
const QUIT_LIMIT_MS = 6000;
const NO_DIR = '';
const LOOK_MS = 30_000;
const READY_POLL_MS = 250;
const READY_LIMIT_MS = 75_000;

type Seat = { root: string | null; give: ((root: string) => void) | null; loaded: boolean; asked: boolean; arrival: Arrival | null };
type Line = { secret: string; reached: (at: ReachAt) => void; sidebar: (sidebar: Sidebar) => void; inbox: (rows: InboxRows) => void };
type Tab = Seat & { info: TabInfo; view: WebContentsView | null; stop: () => Promise<void>; origins: Origins | null; line?: Line; behind?: boolean; peers?: number; used?: number };

const EMPTY_SEAT: Seat = { root: null, give: null, loaded: false, asked: false, arrival: null };

const NAVIGATIONS = new Set(['mainFrame', 'subFrame']);

export type HostConfig = { top?: () => number; left?: () => number; options: () => CliOptions; opened: (dirs: string[], active: string | null) => void; closed: (id: string) => void; leaving?: (id: string) => void; shown?: (id: string | null) => void; pickNext?: (ids: string[]) => FrontTarget | null; reloaded?: (id: string) => void; evicted?: (id: string) => void; moved?: (from: string, to: string) => void; saved?: (dir: string, state: DeskTabs) => void; rail?: (synced: SyncedRail) => void; inboxAsk?: (ask: InboxAskMessage) => void; reloadWanted: (signal: AbortSignal) => Promise<boolean>; log: Log; home?: HomeRoom; recents: () => string[]; busy: (id: string) => boolean };

export type HomeRoom = { on: () => boolean; arrival: (dir: string, root: string) => Promise<Arrival>; runtime: () => Promise<unknown>; settled: () => Promise<unknown> };

export function tabHost(window: BrowserWindow, changed: () => void, pids: PidFile, config: HostConfig) {
  const tabs = new Map<string, Tab>();
  const order: string[] = [];
  const flushes = new Map<string, () => void>();
  let spare: string | null = null;
  let lastSidebar: Sidebar | null = null;
  let lastInbox: InboxRows | null = null;
  const seats = oneShell();
  let raised = '';
  let painting = 0;
  let homeRoute = true;
  let spareTimer: ReturnType<typeof setTimeout> | undefined;
  let active: string | null = null;
  let next = 0;
  let overlay = false;
  let immersive = false;
  let filled = false;
  let quitting = false;
  const playing = new Set<string>();
  const waking = new Set<string>();

  const homeOn = () => config.home?.on() === true;
  const shownId = () => active ?? (homeOn() && homeRoute ? spare : null);
  const listed = () => order.flatMap((id) => tabs.get(id) ?? []);
  const canShow = (tab: Tab) => (homeOn() ? tab.loaded && tab.info.status !== TabStatus.Failed : tab.info.status === TabStatus.Ready);

  const layout = () => {
    const shown = shownId();
    const [width, height] = window.getContentSize();
    const top = immersive ? 0 : (config.top?.() ?? CHROME_HEIGHT);
    const left = immersive || (filled && shown === spare) ? 0 : (config.left?.() ?? 0);
    const size = { w: Math.max(0, width - left), h: Math.max(0, height - top) };
    const front = active === null ? undefined : tabs.get(active);
    const stack = active === null ? [{ id: shown ?? '', box: null }] : front && canShow(front) ? seats.stack() : seats.stack().filter((one) => one.id !== active && !seats.settled());
    for (const [id, tab] of tabs) {
      if (!tab.view) {
        continue;
      }
      const placed = stack.find((one) => one.id === id) ?? { id, box: null };
      const box = boxIn(immersive ? { id, box: null } : placed, seats.roomNow(), size);
      tab.view.setVisible(!overlay && stack.includes(placed) && canShow(tab));
      tab.view.setBounds({ x: left + box.x, y: top + box.y, width: box.w, height: box.h });
    }
    raise(stack.map((one) => one.id));
  };

  const raise = (ids: string[]) => {
    const order = ids.join();
    if (ids.length < 2 || order === raised) {
      return;
    }
    raised = order;
    ids.forEach((id) => {
      const view = tabs.get(id)?.view;
      view && window.contentView.addChildView(view);
    });
  };

  const painted = async (id: string | null) => {
    const contents = id ? tabs.get(id)?.view?.webContents : undefined;
    if (!contents) {
      return;
    }
    const twoFrames = contents.executeJavaScript(AFTER_TWO_FRAMES).catch(() => undefined);
    await Promise.race([twoFrames, new Promise((resolve) => setTimeout(resolve, PAINT_TIMEOUT_MS))]);
  };

  const handedOver = async (contents: WebContents) => {
    await Promise.race([contents.executeJavaScript(HANDED_OVER).catch(() => undefined), new Promise((resolve) => setTimeout(resolve, HANDOVER_MS))]);
  };

  const patch = (id: string, change: Partial<TabInfo>) => {
    const tab = tabs.get(id);
    if (!tab) {
      return;
    }
    tab.info = { ...tab.info, ...change };
    if (change.status === TabStatus.Failed && active !== null && active !== id && id === seats.shell()) {
      seats.drop(id);
      settleOncePainted(active);
    }
    change.status === TabStatus.Failed && active === id && seats.settle();
    layout();
    changed();
  };

  window.on('resize', layout);
  window.on('leave-full-screen', () => {
    immersive = false;
    layout();
  });

  const returnToPreview = (url: string) => [...tabs.values()].map((tab) => (tab.origins ? inPreview(url, tab.origins) : null)).find(Boolean) ?? null;

  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*'] }, (details, done) => {
    const redirectURL = NAVIGATIONS.has(details.resourceType) ? returnToPreview(details.url) : null;
    done(redirectURL ? { redirectURL } : {});
  });

  const tabOf = (contents: WebContents | null) => (contents ? ([...tabs].find(([, tab]) => tab.view?.webContents.id === contents.id)?.[0] ?? null) : null);
  const guard = guardPages(session.defaultSession, {
    playing: (contents) => {
      const id = tabOf(contents);

      return id !== null && playing.has(id);
    },
    editors: () => [...tabs.values()].filter((tab) => URL.canParse(tab.info.url)).map((tab) => new URL(tab.info.url).origin)
  });

  const remember = () => {
    if (!quitting) {
      config.opened(listed().filter((t) => !t.behind).map((t) => t.info.dir), (active && tabs.get(active)?.info.dir) || null);
    }
  };

  const close = async (id: string) => {
    const tab = tabs.get(id);
    if (!tab) {
      return;
    }
    config.leaving?.(id);
    config.evicted?.(id);
    playing.delete(id);
    order.includes(id) && order.splice(order.indexOf(id), 1);
    spare = spare === id ? null : spare;
    if (active === id && !quitting) {
      active = null;
      const remaining = order.filter((each) => !tabs.get(each)?.behind);
      const next = config.pickNext?.(remaining);
      if (next?.kind === 'activate') {
        activate(next.key);
      } else if (next?.kind === 'open') {
        void open(next.folder);
      } else {
        activate(remaining.find((each) => each === seats.shell()) ?? remaining.at(-1) ?? null);
      }
    }
    seats.drop(id);
    active !== null && !seats.settled() && settleOncePainted(active);
    remember();
    layout();
    changed();
    await flushed(id);
    tabs.delete(id);
    config.closed(id);
    if (tab.view) {
      window.contentView.removeChildView(tab.view);
      tab.view.webContents.close();
    }
    await tab.stop();
  };

  const flushed = (id: string) => {
    const tab = tabs.get(id);
    if (!homeOn() || !tab?.view || !tab.loaded || tab.info.dir === NO_DIR) {
      return Promise.resolve();
    }
    const { webContents } = tab.view;

    return new Promise<void>((resolve) => {
      const done = () => (flushes.delete(id), clearTimeout(timer), void config.home!.settled().then(() => resolve()));
      const timer = setTimeout(done, FLUSH_TIMEOUT_MS);
      flushes.set(id, done);
      webContents.send(Channel.FlushWork);
    });
  };

  const handOver = (id: string) => {
    const tab = tabs.get(id);
    const { root, give } = tab ?? EMPTY_SEAT;
    if (!tab || !root || !give) {
      return;
    }
    tab.give = null;
    void config.home?.runtime().then(() => give(root));
  };

  const raiseSpare = (): string => {
    clearTimeout(spareTimer);
    const id = `tab-${++next}`;
    const view = viewOf(id);
    spare = id;
    tabs.set(id, { ...EMPTY_SEAT, info: { id, dir: NO_DIR, name: '', status: TabStatus.Starting, message: '', log: [], url: '', views: [], view: ViewKind.Editor }, view, stop: async () => undefined, origins: null });
    window.contentView.addChildView(view);
    layout();
    void run(id, null, view);

    return id;
  };

  const ensureSpare = () => {
    if (homeOn() && !quitting && spare === null) {
      raiseSpare();
    }
  };

  const spareIn = (ms: number) => {
    clearTimeout(spareTimer);
    spareTimer = setTimeout(ensureSpare, ms);
    spareTimer.unref?.();
  };

  const show = (id: string, front: Front) => seats.show(id, homeOn() ? front : Front.Talk);

  const settle = (id: string) => {
    const tab = tabs.get(id);
    if (active !== id || seats.settled() || (homeOn() && tab && !tab.loaded && tab.info.status !== TabStatus.Failed)) {
      return;
    }
    seats.settle();
    layout();
    changed();
    tabs.get(id)?.view?.webContents.focus();
  };

  const settleOncePainted = (id: string) => {
    const turn = ++painting;
    void painted(id).then(() => turn === painting && settle(id));
  };

  const seat = (dir: string, root: string, place: (id: string) => void, front: Front, carry: Partial<TabInfo> = {}) => {
    const id = spare ?? raiseSpare();
    const tab = tabs.get(id)!;
    spare = null;
    tab.info = { ...tab.info, ...carry, dir, name: basename(root), status: tab.info.url ? TabStatus.Ready : TabStatus.Starting, message: 'starting' };
    place(id);
    active = id;
    show(id, front);
    setTimeout(() => settle(id), ARRIVED_TIMEOUT_MS);
    config.shown?.(id);
    void config.home?.arrival(dir, root).then((arrival) => {
      tab.arrival = arrival;
      tab.root = root;
      handOver(id);
      tab.asked && tab.view?.webContents.send(Channel.Arrival, arrival);
    });
    spareIn(SPARE_AFTER_OPEN_MS);
    remember();
    layout();
    changed();
  };

  const openHere = async (dir: string): Promise<OpenAnswer> => {
    const focus = () => {
      const plan = openStep(listed().map((tab) => tab.info), dir);

      return plan.step === OpenStep.Focus ? plan.id : null;
    };
    const root = focus() ? null : await projectRootAt(dir);
    const open = focus();
    if (open) {
      activate(open);
      return { ok: true };
    }
    if (!root || !existsSync(dir)) {
      return { ok: false, reason: GONE };
    }
    seat(dir, root, (id) => order.push(id), Front.Page);

    return { ok: true };
  };

  const wake = async (id: string, front: Front) => {
    if (waking.has(id)) {
      return;
    }
    waking.add(id);
    try {
      const old = tabs.get(id)!.info;
      const { dir } = old;
      const root = await projectRootAt(dir);
      if (!tabs.has(id)) {
        return;
      }
      if (!existsSync(dir)) {
        active = id;
        show(id, front);
        seats.settle();
        config.shown?.(id);
        patch(id, { status: TabStatus.Failed, message: GONE });
        return;
      }
      seat(
        dir,
        root,
        (seated) => {
          order.splice(order.indexOf(id), 1, seated);
          tabs.delete(id);
          config.moved?.(id, seated);
        },
        front,
        { views: old.views, view: old.view, branch: old.branch, mainBranch: old.mainBranch }
      );
    } finally {
      waking.delete(id);
    }
  };

  const doze = (dir: string, saved: DeskTabs | null = null) => {
    const id = `tab-${++next}`;
    tabs.set(id, {
      ...EMPTY_SEAT,
      info: { id, dir, name: basename(dir), status: TabStatus.Asleep, message: '', log: [], url: '', views: saved?.tabs ?? [], view: saved?.active ?? '', branch: saved?.branch ?? null, mainBranch: saved?.mainBranch ?? null },
      view: null,
      stop: async () => undefined,
      origins: null
    });
    order.push(id);
    changed();
  };

  const run = async (id: string, root: string | null, view: WebContentsView, retry = retries()) => {
    const known = tabs.get(id)?.info.url;
    const options = config.options();
    const cli = await startCli(root, pids, known ? { ...options, editorPort: Number(new URL(known).port) } : options, {
      onLine: (line) => {
        EDITOR_READY.test(line) && spareIn(SPARE_AFTER_READY_MS);
        patch(id, { message: line.replace(/^feega:\s*/, ''), log: [...(tabs.get(id)?.info.log ?? []), line].slice(-MAX_LOG_LINES) });
      },
      onPreview: (app, preview) => {
        const tab = tabs.get(id);
        if (tab) {
          tab.origins = { app: new URL(app), preview: new URL(preview).origin };
        }
      },
      onUrl: async (url) => {
        if (url === known) {
          await handedOver(view.webContents);
        }
        patch(id, { status: TabStatus.Ready, url });
        void view.webContents.loadURL(url);
      },
      onFocus: () => {
        if (window.isDestroyed()) {
          return;
        }
        window.show();
        window.focus();
      },
      onHealth: ({ event, data }) => config.log(event, data),
      onReach: (key) => void reach(id, key),
      onRail: (synced) => config.rail?.(synced),
      onInboxAsk: (ask) => config.inboxAsk?.(ask),
      onPeers: (count) => {
        const tab = tabs.get(id);
        if (tab) {
          tab.peers = count;
          tab.used = Date.now();
        }
      },
      onExit: (tail, how) => {
        const info = tabs.get(id)?.info;
        if (!info) {
          return;
        }
        config.log('host-exit', { status: info.status, ...how });
        if (info.dir === NO_DIR) {
          void close(id);
          retry() === Retry.GiveUp || spareIn(SPARE_AFTER_READY_MS);
          return;
        }
        if (info.status !== TabStatus.Ready) {
          patch(id, { status: TabStatus.Failed, message: tail || 'process exited' });
          return;
        }
        if (retry() === Retry.GiveUp) {
          patch(id, { status: TabStatus.Failed, message: HOST_KEEPS_STOPPING });
          return;
        }
        patch(id, { status: TabStatus.Starting, message: HOST_STOPPED });
        void run(id, tabs.get(id)?.root ?? root, view, retry);
      }
    }, electronShell()).catch((error: Error) => {
      patch(id, { status: TabStatus.Failed, message: error.message });
      return null;
    });

    const tab = tabs.get(id);
    if (tab && cli) {
      tab.stop = cli.stop;
      tab.line = { secret: cli.secret, reached: cli.reached, sidebar: cli.sidebar, inbox: cli.inbox };
      if (lastInbox) {
        cli.inbox(lastInbox);
      }
      if (lastSidebar) {
        cli.sidebar?.(lastSidebar);
      }
      if (root === null) {
        tab.give = cli.give;
        handOver(id);
      }
      return;
    }
    await cli?.stop();
  };

  const viewOf = (id: string): WebContentsView => {
    const view = new WebContentsView({ webPreferences: { preload: VIEW_PRELOAD, contextIsolation: true, sandbox: true, autoplayPolicy: 'document-user-activation-required' } });
    view.webContents.setWindowOpenHandler((details) => guard.windowOpen(details, view.webContents));
    view.setBackgroundColor(OPAQUE_BACKGROUND);
    view.webContents.on('will-frame-navigate', (event) => {
      const tab = tabs.get(id);
      const decision = frameDecision(event.url, tab?.info.url ?? '', tab?.origins ?? null, event.isMainFrame, playing.has(id));
      if (decision === FrameDecision.Allow) {
        return;
      }
      event.preventDefault();
    });
    view.webContents.on('did-fail-load', (_event, _code, _desc, failedUrl, isMainFrame, frameProcessId, frameRoutingId) => {
      const tab = tabs.get(id);
      const editor = tab?.info.url;
      if (isMainFrame) {
        if (!editor || failedUrl === editor) {
          return;
        }
        void view.webContents.loadURL(editor);
        return;
      }
      const next = tab?.origins ? frameAfterFailure(tab.origins.preview, failedUrl) : null;
      const frame = webFrameMain?.fromId(frameProcessId, frameRoutingId);
      const parent = frame?.parent;
      if (!next || !parent || parent.isDestroyed()) {
        return;
      }
      void parent.executeJavaScript(`document.querySelector('iframe[data-testid="app-frame"]')?.setAttribute('src', ${JSON.stringify(next)})`);
    });
    const offerReload = watchEditor({
      contents: view.webContents,
      reload: () => {
        const url = tabs.get(id)?.info.url;
        if (url) {
          void view.webContents.loadURL(url);
        }
      },
      gaveUp: () => patch(id, { status: TabStatus.Failed, message: EDITOR_CRASHED }),
      reloadWanted: config.reloadWanted,
      log: config.log
    });
    const heard = clickWatch({ log: config.log, stuck: offerReload });
    view.webContents.ipc.on(Channel.ClickHeard, (_event, click: HeardClick) => heard(click));
    logFaults(view.webContents, () => tabs.get(id)?.info.url ?? '', config.log);
    view.webContents.on('did-start-navigation', (details) => details.isMainFrame && !details.isSameDocument && config.reloaded?.(id));
    view.webContents.on('did-finish-load', () => {
      const tab = tabs.get(id);
      if (tab) {
        tab.loaded = true;
        homeOn() && view.setBackgroundColor(CLEAR_BACKGROUND);
        layout();
        active === id && !seats.settled() && settleOncePainted(id);
      }
    });

    return view;
  };

  const add = (dir: string): { id: string; view: WebContentsView } => {
    const id = `tab-${++next}`;
    const view = viewOf(id);
    const info: TabInfo = { id, dir, name: basename(dir), status: TabStatus.Starting, message: 'looking for the app', log: [], url: '', views: [], view: ViewKind.Editor };
    tabs.set(id, { ...EMPTY_SEAT, root: null, info, view, stop: async () => undefined, origins: null });
    order.push(id);
    window.contentView.addChildView(view);

    return { id, view };
  };

  const startBehind = async (dir: string) => {
    const root = await projectRootAt(dir);
    if (root !== dir || !existsSync(dir)) {
      return;
    }
    const known = listed().find((tab) => tab.info.dir === dir);
    if (known?.view) {
      return;
    }
    if (known) {
      const view = viewOf(known.info.id);
      known.view = view;
      window.contentView.addChildView(view);
      patch(known.info.id, { status: TabStatus.Starting, message: 'starting dev server' });
      void run(known.info.id, root, view);
      return;
    }
    const hidden = [...tabs.values()].filter((tab) => tab.behind).map((tab) => ({ id: tab.info.id, quiet: quietTab(tab), used: tab.used ?? 0 }));
    const room = roomFor(hidden, Date.now());
    if (!room) {
      return;
    }
    await Promise.all(room.map(close));
    const { id, view } = add(dir);
    tabs.get(id)!.behind = true;
    tabs.get(id)!.used = Date.now();
    tabs.get(id)!.root = root;
    layout();
    changed();
    void run(id, root, view);
  };

  const readyAt = async (dir: string): Promise<Tab | null> => {
    for (let waited = 0; waited < READY_LIMIT_MS; waited += READY_POLL_MS) {
      const tab = listed().find((each) => each.info.dir === dir);
      if (!tab || tab.info.status === TabStatus.Failed) {
        return null;
      }
      if (tab.info.status === TabStatus.Ready && tab.line) {
        return tab;
      }
      await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
    }

    return null;
  };

  const keyOf = (dir: string) => (existsSync(dir) ? dirKey(dir) : null);

  const starting = new Map<string, Promise<void>>();

  const openBehind = async (dir: string): Promise<Tab | null> => {
    const pending = starting.get(dir) ?? startBehind(dir).finally(() => starting.delete(dir));
    starting.set(dir, pending);
    await pending;

    return readyAt(dir);
  };

  const reach = async (asker: string, key: string) => {
    const dir = config.recents().find((each) => keyOf(each) === key);
    const tab = dir ? await openBehind(dir).catch(() => null) : null;
    const open = tab && config.recents().includes(tab.info.dir);
    tabs.get(asker)?.line?.reached({ key, url: open ? tab.info.url : null, secret: open ? tab.line!.secret : '' });
  };

  const quietTab = (tab: Tab) => !tab.peers && !config.busy(tab.info.id) && tab.info.status !== TabStatus.Starting;

  const quiet = idleWatch();
  const look = setInterval(() => {
    const behind = [...tabs.values()].filter((tab) => tab.behind).map((tab) => ({ id: tab.info.id, quiet: quietTab(tab) }));
    quiet(Date.now(), behind).forEach((id) => void close(id));
  }, LOOK_MS);
  look.unref?.();

  const forget = (dir: string) => [...tabs.values()].filter((tab) => tab.behind && tab.info.dir === dir).forEach((tab) => void close(tab.info.id));

  const open = async (dir: string): Promise<OpenAnswer> => {
    if (homeOn()) {
      return openHere(dir);
    }
    const plan = openStep(listed().map((tab) => tab.info), dir);
    if (plan.step === OpenStep.Focus) {
      activate(plan.id);
      return { ok: true };
    }

    const { id, view } = add(dir);
    active = id;
    show(id, Front.Talk);
    seats.settle();
    config.shown?.(id);
    remember();
    layout();
    changed();

    const root = await projectRootAt(dir);
    const tab = tabs.get(id);
    if (!tab) {
      return { ok: false, reason: CLOSED };
    }
    if (!existsSync(dir)) {
      patch(id, { status: TabStatus.Failed, message: GONE });
      return { ok: false, reason: GONE };
    }
    tab.root = root;
    patch(id, { status: TabStatus.Starting, name: basename(root), message: 'starting dev server' });

    await run(id, root, view);

    return { ok: true };
  };

  const activate = (id: string | null, front = Front.Page) => {
    const wanted = id === null ? undefined : tabs.get(id);
    if (wanted && !wanted.view) {
      void wake(id!, front);
      return;
    }
    active = wanted ? id : null;
    wanted && (wanted.behind = false);
    wanted ? show(id!, front) : seats.home();
    active === null && ensureSpare();
    config.shown?.(active);
    remember();
    layout();
    changed();
    wanted && !seats.settled() && settleOncePainted(id!);
  };

  const room = (contents: WebContents, next: SeatRoom) => {
    if (seats.room(tabOf(contents), next)) {
      layout();
      changed();
    }
  };

  const reachChat = (contents: WebContents) => {
    if (seats.reach(tabOf(contents))) {
      layout();
      changed();
    }
  };

  const windows = (): PlaceWindow[] => {
    const open = listed().map((tab) => ({ key: tab.info.id, dir: tab.info.dir, ready: tab.loaded && tab.info.status === TabStatus.Ready }));
    const home = spare ? tabs.get(spare) : undefined;

    return home ? [...open, { key: home.info.id, dir: home.info.dir, ready: home.loaded && home.info.status === TabStatus.Ready }] : open;
  };

  return {
    list: () => listed().map((t) => t.info),
    windows,
    doze,
    ready: ensureSpare,
    landed: (contents: WebContents): Landing => {
      const tab = tabs.get(tabOf(contents) ?? '');
      if (tab) {
        tab.asked = true;
      }

      return { coming: Boolean(tab?.info.dir), arrival: tab?.arrival ?? null };
    },
    shownRoot: (contents: WebContents) => {
      const id = tabOf(contents);

      return id !== null && id === shownId() && !overlay ? (tabs.get(id)?.root ?? null) : null;
    },
    arrived: (contents: WebContents) => settle(tabOf(contents) ?? ''),
    room,
    reachChat,
    seats: () => listed().map((tab) => seats.seatOf(tab.info.id)),
    seatOf: (id: string) => (homeOn() && order.includes(id) ? seats.seatOf(id) : undefined),
    flushed: (contents: WebContents) => flushes.get(tabOf(contents) ?? '')?.(),
    homeRoute: (on: boolean) => {
      homeRoute = on;
      layout();
    },
    sendActive: (channel: string, ...args: unknown[]) => active !== null && tabs.get(active)?.view?.webContents.send(channel, ...args),
    sendHome: (channel: string, ...args: unknown[]) => spare !== null && tabs.get(spare)?.view?.webContents.send(channel, ...args),
    sidebar: (news: Sidebar) => {
      lastSidebar = news;
      for (const tab of tabs.values()) {
        tab.line?.sidebar?.(news);
      }
    },
    inbox: (rows: InboxRows) => {
      if (quitting) {
        return;
      }
      lastInbox = rows;
      for (const tab of tabs.values()) {
        tab.line?.inbox(rows);
      }
    },
    idOf: (dir: string) => listed().find((t) => t.info.dir === dir)?.info.id ?? null,
    homeId: () => spare,
    active: () => active,
    activate,
    tabOf,
    play: (id: string, on: boolean) => (on ? playing.add(id) : playing.delete(id)),
    views: (contents: WebContents, state: DeskTabs) => {
      const id = tabOf(contents);
      const tab = id ? tabs.get(id) : undefined;
      if (!id || !tab) {
        return;
      }
      const branch = state.branch === undefined ? (tab.info.branch ?? null) : state.branch;
      const mainBranch = state.mainBranch === undefined ? (tab.info.mainBranch ?? null) : state.mainBranch;
      const next = { tabs: state.tabs, active: state.active, branch, mainBranch };
      if (!viewsChanged({ tabs: tab.info.views, active: tab.info.view, branch: tab.info.branch ?? null, mainBranch: tab.info.mainBranch ?? null }, next)) {
        return;
      }
      patch(id, { views: state.tabs, view: state.active, branch: next.branch, mainBranch: next.mainBranch });
      config.saved?.(tab.info.dir, next);
    },
    removeView: (id: string, tabId: string) => {
      const tab = tabs.get(id);
      if (!tab) {
        return;
      }
      const closed = closeTabIn(tab.info.views, tab.info.view, tabId);
      const next = { tabs: closed.tabs, active: closed.active, branch: tab.info.branch ?? null, mainBranch: tab.info.mainBranch ?? null };
      if (!viewsChanged({ tabs: tab.info.views, active: tab.info.view, branch: tab.info.branch ?? null, mainBranch: tab.info.mainBranch ?? null }, next)) {
        return;
      }
      patch(id, { views: closed.tabs, view: closed.active });
      config.saved?.(tab.info.dir, next);
    },
    pickView: (id: string, view: string) => {
      activate(id);
      tabs.get(id)?.view?.webContents.send(Channel.ShowView, view);
    },
    dropView: (id: string, view: string) => tabs.get(id)?.view?.webContents.send(Channel.CloseView, view),
    send: (id: string, channel: string, ...args: unknown[]) => tabs.get(id)?.view?.webContents.send(channel, ...args),
    open,
    close,
    forget,
    relayout: layout,
    reloadAll: () => tabs.forEach((tab) => tab.info.url && void tab.view?.webContents.loadURL(tab.info.url)),
    retry: async (id: string) => {
      const dir = tabs.get(id)?.info.dir;
      await close(id);
      if (dir) {
        await open(dir);
      }
    },
    immersive: (on: boolean) => {
      immersive = on;
      window.setFullScreen(on);
      layout();
    },
    fills: (on: boolean) => {
      filled = on;
      layout();
    },
    overlay: async (open: boolean) => {
      overlay = open;
      layout();
      if (!open) {
        await painted(shownId());
      }
    },
    closeAll: () => {
      quitting = true;
      clearInterval(look);
      return Promise.race([Promise.all([...tabs.keys()].map(close)), new Promise((resolve) => setTimeout(resolve, QUIT_LIMIT_MS))]);
    }
  };
}
