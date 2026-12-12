import type { Browser } from 'playwright';
import { SLOW_PAGE_MS } from '../src/swarm/mood.ts';
import { MIN_TAP_PX } from '../src/swarm/stub-pilot.ts';
import { IssueKind, issuesOfReport, type CheckReport } from '../src/webview/site-issues.ts';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const MIN_CONTRAST = 4.5;

export type Facts = { path: string; phone: boolean; loadMs: number; tinyTaps: { text: string; h: number }[]; missingAlt: number; lowContrast: { text: string; ratio: number }[]; brokenLinks: string[]; sideways: number; issues: string[] };

type Scan = { links: { path: string; text: string }[]; tiny: { text: string; h: number }[]; noAlt: number; contrast: { text: string; ratio: number }[]; scrollWidth: number; width: number };

const scan = ({ minTap, minContrast }: { minTap: number; minContrast: number }): Scan => {
  const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number);
  const lum = ([r, g, b]: number[]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const backdrop = (el: Element | null): number[] | null => {
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none' || Number(style.opacity) < 1) {
        return null;
      }
      const c = rgb(style.backgroundColor);
      if (c.length >= 3 && (c[3] ?? 1) > 0.5) {
        return c;
      }
    }

    return null;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();

    return r.width > 0 && r.height > 0;
  };
  const anchors = [...document.querySelectorAll('a[href], button')].filter(visible);
  const links = [...document.querySelectorAll('a[href^="/"]')].map((a) => ({ path: (a as HTMLAnchorElement).pathname, text: (a.textContent ?? '').trim() }));
  const tiny = anchors.map((a) => ({ text: (a.textContent ?? '').trim(), h: Math.round(a.getBoundingClientRect().height) })).filter((a) => a.text !== '' && a.h < minTap);
  const noAlt = [...document.querySelectorAll('img')].filter((img) => visible(img) && !img.hasAttribute('alt')).length;
  const seen = new Set<string>();
  const contrast = [...document.querySelectorAll('p, a, h1, h2, h3, li, span, button')]
    .filter((el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== ''))
    .flatMap((el) => {
      const fg = rgb(getComputedStyle(el).color);
      const bg = backdrop(el);
      if (bg === null) {
        return [];
      }
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
      const text = (el.textContent ?? '').trim().slice(0, 40);
      if (ratio >= minContrast || ratio < 2 || seen.has(text)) {
        return [];
      }
      seen.add(text);

      return [{ text, ratio }];
    });

  return { links, tiny, noAlt, contrast, scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth };
};

export function factsFinder(browser: Browser, origin: string) {
  const statuses = new Map<string, number | null>();
  const cache = new Map<string, Facts>();

  async function statusOf(path: string): Promise<number | null> {
    if (!statuses.has(path)) {
      statuses.set(path, await fetch(new URL(path, origin)).then((r) => r.status, () => null));
    }

    return statuses.get(path)!;
  }

  return async function factsOf(path: string, phone: boolean): Promise<Facts> {
    const key = `${path}|${phone}`;
    const known = cache.get(key);
    if (known) {
      return known;
    }
    const page = await browser.newPage({ viewport: phone ? PHONE : DESKTOP });
    const began = Date.now();
    await page.goto(new URL(path, origin).href, { waitUntil: 'load' }).catch(() => undefined);
    const loadMs = Date.now() - began;
    const found = await page.evaluate(scan, { minTap: MIN_TAP_PX, minContrast: MIN_CONTRAST }).catch((e): Scan => (console.log("SCAN FAILED", String(e).slice(0, 300)), { links: [], tiny: [], noAlt: 0, contrast: [], scrollWidth: 0, width: 0 }));
    await page.close();
    const unique = [...new Map(found.links.map((l) => [l.path, l])).values()];
    await Promise.all(unique.map((l) => statusOf(l.path)));
    const report: CheckReport = { path, viewport: { w: phone ? PHONE.width : DESKTOP.width, h: 0 }, errors: [], links: unique.map((l) => ({ path: l.path, src: null, text: l.text })), overflow: { page: found.scrollWidth ? { scrollWidth: found.scrollWidth, width: found.width } : null, elements: [] }, clipped: [] };
    const issues = issuesOfReport(report, { statuses: Object.fromEntries(statuses) });
    const brokenLinks = issues.filter((i) => i.kind === IssueKind.LinkBroken).map((i) => i.message);
    const sideways = issues.some((i) => i.kind === IssueKind.PageOverflow) ? found.scrollWidth - found.width : 0;
    const facts = { path, phone, loadMs, tinyTaps: phone ? found.tiny : [], missingAlt: found.noAlt, lowContrast: found.contrast, brokenLinks, sideways, issues: issues.map((i) => i.message) };
    cache.set(key, facts);

    return facts;
  };
}

export function notesOf(facts: Facts): string[] {
  const out: string[] = [];
  if (facts.loadMs > SLOW_PAGE_MS) {
    out.push(`Slow load: ${facts.path} took ${(facts.loadMs / 1000).toFixed(1)}s to load`);
  }
  facts.tinyTaps.slice(0, 2).forEach((t) => out.push(`Small to tap on a phone: "${t.text}" is ${t.h}px tall, under ${MIN_TAP_PX}px`));
  if (facts.missingAlt > 0) {
    out.push(`${facts.missingAlt} image${facts.missingAlt === 1 ? ' has' : 's have'} no alt text on ${facts.path}`);
  }
  facts.lowContrast.slice(0, 2).forEach((c) => out.push(`Low contrast: "${c.text}" is ${c.ratio}:1, under ${MIN_CONTRAST}:1`));
  facts.brokenLinks.slice(0, 2).forEach((m) => out.push(`Broken link: ${m}`));
  if (facts.sideways > 0) {
    out.push(`The page scrolls sideways on a phone by ${facts.sideways}px`);
  }

  return out;
}

