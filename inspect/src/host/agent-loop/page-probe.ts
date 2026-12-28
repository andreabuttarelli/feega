import { bridgeRules, type CheckReport } from '../../webview/site-issues';
import { launchChrome, type Chrome, type ChromePage } from './chrome';
import { installedBrowser } from '../render-page';
import { Device } from './frames';
import type { RawOutline } from './outline-view';

export const OUTLINE = 'feega:outline';
export const OUTLINED = 'feega:outlined';
export const CHECK = 'feega:check';
export const CHECKED = 'feega:checked';
export const CHECK_LINKS = 'feega:check-links';
export const LINKS_CHECKED = 'feega:links-checked';

export const OUTLINE_CAP = 80;
const LINK_CONCURRENCY = 3;
const BRIDGE_WAIT_MS = 5000;
const NO_BRIDGE = 'The page did not answer Feega. Add feega-source-map to the project and restart the dev server.';
const NO_BROWSER = 'No headless browser is installed here. Run npx playwright install chromium, or set FEEGA_CHROMIUM to a Chrome binary.';
const SHEET_GAP = 24;
const LABEL_HEIGHT = 40;
const PNG_WIDTH_AT = 16;
const MAX_SHEET_WIDTH = 4000;

export type Shot = { label: string; png: string };

export type Checked = { report: CheckReport; statuses: Record<string, number | null> };

export type Probe = {
  look: (url: string, device: Device) => Promise<{ png: string; outline: RawOutline }>;
  check: (url: string, device: Device) => Promise<Checked>;
  sideBySide: (shots: Shot[]) => Promise<string>;
  close: () => Promise<void>;
};

const askBridge = (request: object, answerType: string): string => `new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(${JSON.stringify(NO_BRIDGE)})), ${BRIDGE_WAIT_MS});
  addEventListener('message', function heard(event) {
    if (event.data?.type !== ${JSON.stringify(answerType)}) return;
    removeEventListener('message', heard);
    clearTimeout(timer);
    resolve(event.data);
  });
  postMessage(${JSON.stringify(request)}, '*');
})`;

const sheetHtml = (shots: Shot[]): string => `<!doctype html><body style="margin:0;background:#fff;font:600 20px system-ui;display:flex;gap:${SHEET_GAP}px;align-items:flex-start;padding:${SHEET_GAP}px">${shots
  .map((s) => `<figure style="margin:0"><figcaption style="height:${LABEL_HEIGHT}px;color:#111">${s.label.replace(/</g, '&lt;')}</figcaption><img style="display:block;border:1px solid #ccc" src="data:image/png;base64,${s.png}"></figure>`)
  .join('')}</body>`;

export function pageProbe(binary: () => Promise<string | null> = installedBrowser): Probe {
  let started: Promise<Chrome> | null = null;

  const chrome = (): Promise<Chrome> => {
    started ??= binary().then((path) => {
      if (!path) {
        throw new Error(NO_BROWSER);
      }

      return launchChrome(path);
    });
    started.catch(() => (started = null));

    return started;
  };

  async function within<T>(url: string, device: Device, work: (page: ChromePage) => Promise<T>): Promise<T> {
    const page = await (await chrome()).page(device);
    try {
      await page.open(url);

      return await work(page);
    } finally {
      await page.close();
    }
  }

  return {
    look: (url, device) =>
      within(url, device, async (page) => {
        const { outline } = await page.evaluate<{ outline: RawOutline }>(askBridge({ type: OUTLINE, cap: OUTLINE_CAP }, OUTLINED));

        return { png: await page.screenshot(), outline };
      }),
    check: (url, device) =>
      within(url, device, async (page) => {
        const { report } = await page.evaluate<{ report: CheckReport }>(askBridge({ type: CHECK, rules: bridgeRules() }, CHECKED));
        const paths = [...new Set(report.links.map((l) => l.path))];
        const { results } = paths.length === 0 ? { results: [] } : await page.evaluate<{ results: { path: string; status: number | null }[] }>(askBridge({ type: CHECK_LINKS, paths, concurrency: LINK_CONCURRENCY }, LINKS_CHECKED));

        return { report, statuses: Object.fromEntries(results.map((r) => [r.path, r.status])) };
      }),
    sideBySide: async (shots) => {
      const dataUrl = `data:text/html;base64,${Buffer.from(sheetHtml(shots)).toString('base64')}`;
      const width = Math.min(shots.reduce((sum, s) => sum + Buffer.from(s.png, 'base64').readUInt32BE(PNG_WIDTH_AT) + SHEET_GAP, SHEET_GAP), MAX_SHEET_WIDTH);
      const page = await (await chrome()).page(Device.Desktop, width);
      try {
        await page.open(dataUrl);

        return await page.screenshot();
      } finally {
        await page.close();
      }
    },
    close: async () => void (started && (await (await started.catch(() => null))?.close()))
  };
}
