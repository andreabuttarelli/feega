import { linkSitesOf } from './links.js';
import { clippedOf, overflowOf } from './site-mobile.js';
import { designFactsOf } from './site-design.js';
import { boxesOf } from './site-boxes.js';

export const CHECK = 'feega:check';
export const CHECKED = 'feega:checked';
export const CHECK_LINKS = 'feega:check-links';
export const LINKS_CHECKED = 'feega:links-checked';

const FAILED_STATUS = 400;

export function checkReport(win, rules, errors, { tied = true } = {}) {
  const report = {
    path: win.location.pathname,
    viewport: { w: win.innerWidth, h: win.innerHeight },
    errors,
    links: linkSitesOf(win.document, win.location.origin, rules.linkCap),
    overflow: overflowOf(win, rules),
    clipped: clippedOf(win, rules),
    design: designFactsOf(win, { tied })
  };

  return { ...report, boxes: boxesOf(win, report) };
}

async function statusOf(path, fetchFn) {
  try {
    const head = await fetchFn(path, { method: 'HEAD', cache: 'no-store' });
    if (head.status < FAILED_STATUS) {
      return head.status;
    }

    return (await fetchFn(path, { method: 'GET', cache: 'no-store' })).status;
  } catch {
    return null;
  }
}

export async function linkStatuses(paths, { fetchFn, concurrency }) {
  const queue = [...new Set(paths)];
  const results = new Map();

  async function worker() {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      results.set(path, await statusOf(path, fetchFn));
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));

  return [...new Set(paths)].map((path) => ({ path, status: results.get(path) ?? null }));
}
