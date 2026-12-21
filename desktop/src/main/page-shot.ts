import { BrowserWindow } from 'electron';

export type PageShotAsk = { url: string; width: number; height: number; scale: number };

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const MAX_EDGE_PX = 8000;
const MAX_SCALE = 4;
const SETTLE_TIMEOUT_MS = 20_000;
const CDP_VERSION = '1.3';

const SETTLED = `(async () => {
  const deadline = Date.now() + ${SETTLE_TIMEOUT_MS};
  while (!document.querySelector('#root')?.children.length && Date.now() < deadline) {
    await new Promise((done) => setTimeout(done, 50));
  }
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => (image.complete ? null : image.decode().catch(() => null))));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
})()`;

const whole = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;

export function pageShotAskOf(raw: unknown): PageShotAsk | null {
  const ask = raw as Partial<PageShotAsk> | null;
  if (typeof ask?.url !== 'string' || !whole(ask.width, MAX_EDGE_PX) || !whole(ask.height, MAX_EDGE_PX) || !whole(ask.scale, MAX_SCALE)) {
    return null;
  }
  try {
    const url = new URL(ask.url);

    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) ? { url: url.toString(), width: ask.width, height: ask.height, scale: ask.scale } : null;
  } catch {
    return null;
  }
}

export async function pageShot({ url, width, height, scale }: PageShotAsk): Promise<string | null> {
  const window = new BrowserWindow({ show: false, width, height, useContentSize: true, frame: false, transparent: true, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  try {
    await window.loadURL(url);
    const contents = window.webContents;
    contents.debugger.attach(CDP_VERSION);
    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    await contents.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await contents.executeJavaScript(SETTLED);
    const shot = await contents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: false });

    return typeof shot?.data === 'string' ? shot.data : null;
  } catch {
    return null;
  } finally {
    window.destroy();
  }
}
