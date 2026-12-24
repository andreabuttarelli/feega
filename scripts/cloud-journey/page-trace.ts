import type { Page } from 'playwright';

const KEPT_LINES = 40;
const SHOWN_LINES = 25;
const BAD_STATUS = 400;
const BODY_CHARS = 200;

const lines = new WeakMap<Page, string[]>();
const loads = new WeakMap<Page, number>();

function note(page: Page, line: string): void {
  const kept = lines.get(page) ?? [];
  kept.push(line);
  kept.length > KEPT_LINES && kept.shift();
  lines.set(page, kept);
}

export function tracePage(page: Page): void {
  const startedMs = Date.now();
  const at = () => `${((Date.now() - startedMs) / 1000).toFixed(1)}s`;
  page.on('console', (message) => message.type() === 'error' && note(page, `${at()} console ${message.text().slice(0, 160)}`));
  page.on('pageerror', (error) => note(page, `${at()} pageerror ${error.message.slice(0, 160)}`));
  page.on('requestfailed', (request) => note(page, `${at()} failed ${request.method()} ${request.url().slice(0, 100)} ${request.failure()?.errorText ?? ''}`));
  page.on('response', (response) => response.status() >= BAD_STATUS && note(page, `${at()} ${response.status()} ${response.request().method()} ${response.url().slice(0, 100)}`));
  page.on('load', () => loads.set(page, Date.now() - startedMs));
}

export const loadMs = (page: Page): number | undefined => loads.get(page);

export async function pageReport(page: Page): Promise<string> {
  const body = (await page.locator('body').innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ').slice(0, BODY_CHARS);
  const frames = page.frames().map((frame) => frame.url().slice(0, 80));
  const logs = (lines.get(page) ?? []).slice(-SHOWN_LINES);

  return `url ${page.url()}; page text "${body}"; frames ${frames.join(' , ')}; load event at ${loadMs(page) ?? 'never'} ms; logs: ${logs.length === 0 ? 'none' : logs.join(' | ')}`;
}
