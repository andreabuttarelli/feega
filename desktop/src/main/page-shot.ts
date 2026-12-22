import { countsVisits } from './analytics-hosts';
import { BrowserWindow, type WebContents } from 'electron';

export type PageShotAsk = { url: string; width: number; height: number; scale: number };

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const MAX_EDGE_PX = 8000;
const MAX_SCALE = 4;
const SETTLE_TIMEOUT_MS = 20_000;
const CDP_VERSION = '1.3';

const NETWORK_IDLE_MAX_MS = 3000;

function networkIdle(contents: WebContents): Promise<void> {
  return new Promise((done) => {
    const finish = () => (contents.debugger.removeListener('message', heard), clearTimeout(timer), done());
    const heard = (_event: unknown, method: string, params: { name?: string }) => method === 'Page.lifecycleEvent' && params.name === 'networkIdle' && finish();
    const timer = setTimeout(finish, NETWORK_IDLE_MAX_MS);
    contents.debugger.on('message', heard);
    void contents.debugger.sendCommand('Page.enable').then(() => contents.debugger.sendCommand('Page.setLifecycleEventsEnabled', { enabled: true })).catch(finish);
  });
}

const QUIET_MS = 500;
const QUIET_MAX_MS = 2000;

const SETTLED_LOADED = `(async () => {
  if (document.readyState !== 'complete') {
    await new Promise((done) => addEventListener('load', done, { once: true }));
  }
  await new Promise((done) => {
    let timer;
    const finish = () => (observer.disconnect(), done());
    const arm = () => (clearTimeout(timer), (timer = setTimeout(finish, ${QUIET_MS})));
    const observer = new MutationObserver(arm);
    observer.observe(document, { subtree: true, childList: true });
    setTimeout(finish, ${QUIET_MAX_MS});
    arm();
  });
  await document.fonts.ready;
  await Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => null)));
  await Promise.all([...document.images].map((image) => (image.complete ? null : image.decode().catch(() => null))));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
})()`;

const SETTLED = `(async () => {
  const deadline = Date.now() + ${SETTLE_TIMEOUT_MS};
  while (!document.querySelector('#root')?.children.length && Date.now() < deadline) {
    await new Promise((done) => setTimeout(done, 50));
  }
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => (image.complete ? null : image.decode().catch(() => null))));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
})()`;

const MAX_SNAP_EDGE_PX = 15_000;
const SNAP_BEYOND_VIEWPORT = true;

export type PageSnapAsk = { url: string; width: number; height: number; scale: number; maxHeight: number; messages: object[] };
export type PageSnap = { png: string; height: number; capped: boolean };

const loopbackUrl = (raw: unknown): string | null => {
  if (typeof raw !== 'string') {
    return null;
  }
  try {
    const url = new URL(raw);

    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
};

const DRESS_SETTLE_MS = 300;
const dressed = (messages: object[]) => `(async () => { ${JSON.stringify(messages)}.forEach((m) => window.postMessage(m, '*')); await new Promise((done) => setTimeout(done, ${DRESS_SETTLE_MS})); })()`;

const whole = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;

const ceiled = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.ceil(value) : Number.NaN);

export function pageShotAskOf(raw: unknown): PageShotAsk | null {
  const ask = raw as Partial<PageShotAsk> | null;
  const width = ceiled(ask?.width);
  const height = ceiled(ask?.height);
  if (typeof ask?.url !== 'string' || !whole(width, MAX_EDGE_PX) || !whole(height, MAX_EDGE_PX) || !whole(ask.scale, MAX_SCALE)) {
    return null;
  }
  try {
    const url = new URL(ask.url);

    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) ? { url: url.toString(), width, height, scale: ask.scale } : null;
  } catch {
    return null;
  }
}

async function frameShot(window: BrowserWindow, { url, width, height, scale }: PageShotAsk): Promise<string | null> {
  const contents = window.webContents;
  await window.loadURL(url);
  contents.debugger.attach(CDP_VERSION);
  await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await contents.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await contents.executeJavaScript(SETTLED);
  const shot = await contents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: false });

  return typeof shot?.data === 'string' ? shot.data : null;
}

const logged = (error: unknown): null => (console.error('frame picture failed', error), null);

export async function pageShot(ask: PageShotAsk): Promise<string | null> {
  const window = new BrowserWindow({ show: false, width: ask.width, height: ask.height, useContentSize: true, frame: false, transparent: true, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  try {
    const png = await within(SNAP_DEADLINE_MS, frameShot(window, ask).catch(logged));
    png === null && console.error('frame picture ended without a picture', ask.url);

    return png;
  } finally {
    window.destroy();
  }
}

export function pageSnapAskOf(raw: unknown): PageSnapAsk | null {
  const ask = raw as Partial<PageSnapAsk> | null;
  const url = loopbackUrl(ask?.url);
  const fraction = typeof ask?.scale === 'number' && ask.scale > 0 && ask.scale <= 1;
  if (!url || !fraction || !whole(ask?.width, MAX_EDGE_PX) || !whole(ask?.height, MAX_EDGE_PX) || !whole(ask?.maxHeight, MAX_SNAP_EDGE_PX)) {
    return null;
  }

  const messages = Array.isArray(ask?.messages) ? ask.messages.filter((m) => typeof m === 'object' && m !== null) : [];

  return { url, width: ask!.width!, height: ask!.height!, scale: ask!.scale!, maxHeight: ask!.maxHeight!, messages };
}

const SNAP_DEADLINE_MS = 45_000;
const BLANK = 'about:blank';
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const readsOnly = (method: string): boolean => READ_METHODS.has(method.toUpperCase());

export const within = <T>(ms: number, work: Promise<T>): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), ms)));

  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

export const oneAtATime = () => {
  let last: Promise<unknown> = Promise.resolve();

  return <T>(work: () => Promise<T>): Promise<T> => {
    const turn = last.then(work, work);
    last = turn.catch(() => null);

    return turn;
  };
};

const lane = oneAtATime();

function onlyReading(contents: WebContents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.setAudioMuted(true);
  contents.debugger.on('message', (_event, method, params: { requestId?: string; request?: { method: string; url?: string } }) => {
    if (method === 'Page.javascriptDialogOpening') {
      void contents.debugger.sendCommand('Page.handleJavaScriptDialog', { accept: false }).catch(() => null);
    }
    if (method === 'Fetch.requestPaused') {
      const verb = readsOnly(params.request?.method ?? 'GET') && !countsVisits(params.request?.url ?? '') ? 'Fetch.continueRequest' : 'Fetch.failRequest';
      void contents.debugger.sendCommand(verb, { requestId: params.requestId, ...(verb === 'Fetch.failRequest' ? { errorReason: 'BlockedByClient' } : {}) }).catch(() => null);
    }
  });
}

async function shoot(window: BrowserWindow, { url, width, height, scale, maxHeight, messages }: PageSnapAsk): Promise<PageSnap | null> {
  const contents = window.webContents;
  await window.loadURL(BLANK);
  contents.debugger.attach(CDP_VERSION);
  onlyReading(contents);
  await contents.debugger.sendCommand('Page.enable');
  process.env.FEEGA_SNAP_DEBUG && console.error('done', "await contents.debugger.sendCommand('Pag");
  process.env.NOFETCH || (await contents.debugger.sendCommand('Fetch.enable', { patterns: [{ urlPattern: '*' }] }));
  await window.loadURL(url);
  await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await networkIdle(contents);
  process.env.FEEGA_SNAP_DEBUG && console.error('done', 'await networkIdle(contents);');
  await contents.executeJavaScript(SETTLED_LOADED);
  process.env.FEEGA_SNAP_DEBUG && console.error('done', 'await contents.executeJavaScript(SETTLED');
  messages.length > 0 && (await contents.executeJavaScript(dressed(messages)));
  const whole = await contents.executeJavaScript('document.documentElement.scrollHeight');
  const shown = Math.min(Math.max(whole, height), maxHeight);
  const shot = await contents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height: shown, scale }, captureBeyondViewport: SNAP_BEYOND_VIEWPORT });

  return typeof shot?.data === 'string' ? { png: shot.data, height: shown, capped: whole > shown } : null;
}

export function pageSnap(ask: PageSnapAsk): Promise<PageSnap | null> {
  return lane(async () => {
    const window = new BrowserWindow({ show: false, width: ask.width, height: ask.height, useContentSize: true, frame: false, transparent: true, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    try {
      return await within(SNAP_DEADLINE_MS, shoot(window, ask).catch((error) => (process.env.FEEGA_SNAP_DEBUG && console.error('snap failed', error), null)));
    } finally {
      window.destroy();
    }
  });
}
