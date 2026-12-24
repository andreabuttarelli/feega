import { session, WebContentsView, webFrameMain, type BrowserWindow, type WebContents } from 'electron';
import { basename, join } from 'node:path';
import { chosenApp } from '../../../inspect/src/host/app-root';
import { inPreview, type Origins } from '../../../inspect/src/host/preview-headers';
import { diskTree } from './app-tree';
import { startCli, type CliOptions } from './cli-process';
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
import { Channel, TabStatus, type TabInfo, type ViewInfo } from './types';

export const CHROME_HEIGHT = TAB_BAR_HEIGHT;
const MAX_LOG_LINES = 200;
const VIEW_PRELOAD = join(__dirname, 'view-preload.cjs');
const OPAQUE_BACKGROUND = '#0e0e0e';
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
const NO_APP = 'no web app (package.json) found in this folder';

type Tab = { info: TabInfo; view: WebContentsView; stop: () => Promise<void>; origins: Origins | null };

const NAVIGATIONS = new Set(['mainFrame', 'subFrame']);

export type HostConfig = { top?: () => number; left?: () => number; options: () => CliOptions; opened: (dirs: string[], active: string | null) => void; closed: (id: string) => void; reloadWanted: (signal: AbortSignal) => Promise<boolean>; log: Log };

export function tabHost(window: BrowserWindow, changed: () => void, pids: PidFile, config: HostConfig) {
  const tabs = new Map<string, Tab>();
  let active: string | null = null;
  let next = 0;
  let overlay = false;
  let immersive = false;
  let quitting = false;
  const playing = new Set<string>();

  const layout = () => {
    const [width, height] = window.getContentSize();
    const top = immersive ? 0 : (config.top?.() ?? CHROME_HEIGHT);
    const left = immersive ? 0 : (config.left?.() ?? 0);
    for (const [id, tab] of tabs) {
      tab.view.setVisible(!overlay && id === active && tab.info.status === TabStatus.Ready);
      tab.view.setBounds({ x: left, y: top, width: Math.max(0, width - left), height: Math.max(0, height - top) });
    }
  };

  const painted = async (id: string | null) => {
    const contents = id ? tabs.get(id)?.view.webContents : undefined;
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

  const tabOf = (contents: WebContents | null) => (contents ? ([...tabs].find(([, tab]) => tab.view.webContents.id === contents.id)?.[0] ?? null) : null);
  const guard = guardPages(session.defaultSession, {
    playing: (contents) => {
      const id = tabOf(contents);

      return id !== null && playing.has(id);
    },
    editors: () => [...tabs.values()].filter((tab) => URL.canParse(tab.info.url)).map((tab) => new URL(tab.info.url).origin)
  });

  const remember = () => {
    if (!quitting) {
      config.opened([...tabs.values()].map((t) => t.info.dir), (active && tabs.get(active)?.info.dir) || null);
    }
  };

  const close = async (id: string) => {
    const tab = tabs.get(id);
    if (!tab) {
      return;
    }
    tabs.delete(id);
    playing.delete(id);
    config.closed(id);
    window.contentView.removeChildView(tab.view);
    tab.view.webContents.close();
    if (active === id) {
      active = [...tabs.keys()].at(-1) ?? null;
    }
    remember();
    layout();
    changed();
    await tab.stop();
  };

  const run = async (id: string, root: string, view: WebContentsView, retry = retries()) => {
    const known = tabs.get(id)?.info.url;
    const options = config.options();
    const cli = await startCli(root, pids, known ? { ...options, editorPort: Number(new URL(known).port) } : options, {
      onLine: (line) => patch(id, { message: line.replace(/^feega:\s*/, ''), log: [...(tabs.get(id)?.info.log ?? []), line].slice(-MAX_LOG_LINES) }),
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
      onExit: (tail, how) => {
        const info = tabs.get(id)?.info;
        if (!info) {
          return;
        }
        config.log('host-exit', { status: info.status, ...how });
        if (info.status !== TabStatus.Ready) {
          patch(id, { status: TabStatus.Failed, message: tail || 'process exited' });
          return;
        }
        if (retry() === Retry.GiveUp) {
          patch(id, { status: TabStatus.Failed, message: HOST_KEEPS_STOPPING });
          return;
        }
        patch(id, { status: TabStatus.Starting, message: HOST_STOPPED });
        void run(id, root, view, retry);
      }
    }).catch((error: Error) => {
      patch(id, { status: TabStatus.Failed, message: error.message });
      return null;
    });

    const tab = tabs.get(id);
    if (tab && cli) {
      tab.stop = cli.stop;
      return;
    }
    await cli?.stop();
  };

  const open = async (dir: string) => {
    const plan = openStep([...tabs.values()].map((tab) => tab.info), dir);
    if (plan.step === OpenStep.Focus) {
      activate(plan.id);
      return;
    }

    const id = `tab-${++next}`;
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
    const info: TabInfo = { id, dir, name: basename(dir), status: TabStatus.Starting, message: 'looking for the app', log: [], url: '', views: [], view: ViewKind.Editor };
    tabs.set(id, { info, view, stop: async () => undefined, origins: null });
    window.contentView.addChildView(view);
    active = id;
    remember();
    layout();
    changed();

    const root = await chosenApp(dir, dir, diskTree);
    if (!tabs.has(id)) {
      return;
    }
    if (!root) {
      patch(id, { status: TabStatus.Failed, message: NO_APP });
      return;
    }
    patch(id, { status: TabStatus.Starting, name: basename(root), message: 'starting dev server' });

    await run(id, root, view);
  };

  const activate = (id: string | null) => {
    active = id !== null && tabs.has(id) ? id : null;
    remember();
    layout();
    changed();
  };

  return {
    list: () => [...tabs.values()].map((t) => t.info),
    idOf: (dir: string) => [...tabs.values()].find((t) => t.info.dir === dir)?.info.id ?? null,
    active: () => active,
    activate,
    tabOf,
    play: (id: string, on: boolean) => (on ? playing.add(id) : playing.delete(id)),
    views: (contents: WebContents, state: { tabs: ViewInfo[]; active: string }) => {
      const id = tabOf(contents);
      if (id) {
        patch(id, { views: state.tabs, view: state.active });
      }
    },
    pickView: (id: string, view: string) => {
      activate(id);
      tabs.get(id)?.view.webContents.send(Channel.ShowView, view);
    },
    dropView: (id: string, view: string) => tabs.get(id)?.view.webContents.send(Channel.CloseView, view),
    send: (id: string, channel: string, ...args: unknown[]) => tabs.get(id)?.view.webContents.send(channel, ...args),
    open,
    close,
    relayout: layout,
    reloadAll: () => tabs.forEach((tab) => tab.info.url && void tab.view.webContents.loadURL(tab.info.url)),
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
    overlay: async (open: boolean) => {
      overlay = open;
      layout();
      if (!open) {
        await painted(active);
      }
    },
    closeAll: () => {
      quitting = true;
      return Promise.all([...tabs.keys()].map(close));
    }
  };
}
