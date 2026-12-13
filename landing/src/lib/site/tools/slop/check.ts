import { fetchFollowing, type Fetcher } from './fetch';
import { parseTarget, type GuardOptions, type Resolver } from './guard';
import { buildPage, stylesheetHrefsOf } from './page';
import { RULES } from './rules';
import { bandOf, groupFindings, scoreOf, toFindings, type Band, type Finding, type Grouped, type Hit } from './score';

export const MAX_STYLESHEETS = 10;
export const CHECK_TIMEOUT_MS = 8000;
const MIN_READABLE_TEXT = 200;

export type CheckDeps = { readonly fetcher: Fetcher; readonly resolve: Resolver; readonly guard?: GuardOptions; readonly timeoutMs?: number };

export type Report = {
  readonly url: string;
  readonly finalUrl: string;
  readonly score: number;
  readonly band: Band;
  readonly findings: readonly Finding[];
  readonly groups: readonly Grouped[];
  readonly stats: { readonly stylesheets: number; readonly skipped: number; readonly textLength: number };
  readonly notes: readonly string[];
};

export function analyze(html: string, stylesheets: readonly string[]): Hit[] {
  const page = buildPage(html, stylesheets);

  return RULES.map((rule) => ({ id: rule.id, snippets: rule.detect(page) })).filter((hit) => hit.snippets.length > 0);
}

const resolveHref = (href: string, base: string): URL | null => {
  try {
    return new URL(href, base);
  } catch {
    return null;
  }
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export async function runCheck(raw: string, deps: CheckDeps): Promise<Report> {
  const start = parseTarget(raw, deps.guard);
  const signal = AbortSignal.timeout(deps.timeoutMs ?? CHECK_TIMEOUT_MS);
  const fetchDeps = { fetcher: deps.fetcher, resolve: deps.resolve, signal, guard: deps.guard };

  const page = await fetchFollowing(start, fetchDeps, 'html');

  const hrefs = stylesheetHrefsOf(page.body)
    .map((href) => resolveHref(href, page.url))
    .filter((url): url is URL => url !== null)
    .filter((url, i, all) => all.findIndex((other) => other.href === url.href) === i)
    .slice(0, MAX_STYLESHEETS);

  const settled = await Promise.allSettled(hrefs.map((url) => fetchFollowing(url, fetchDeps, 'css')));
  const sheets = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value.body] : []));
  const skipped = hrefs.length - sheets.length;

  const hits = analyze(page.body, sheets);
  const findings = toFindings(hits);
  const score = scoreOf(hits);
  const textLength = buildPage(page.body).text.length;

  const notes = [
    ...(textLength < MIN_READABLE_TEXT ? ['This page builds its content in the browser, so the copy rules saw very little text.'] : []),
    ...(skipped > 0 ? [`${plural(skipped, 'stylesheet')} could not be read, so some visual rules saw less.`] : [])
  ];

  return { url: start.href, finalUrl: page.url, score, band: bandOf(score), findings, groups: groupFindings(findings), stats: { stylesheets: sheets.length, skipped, textLength }, notes };
}
