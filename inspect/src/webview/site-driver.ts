import { BRIDGE_READY, CHECK, CHECKED, CHECK_LINKS, LINKS, LINKS_CHECKED } from '../messages';
import { LIMITS, bridgeRules, type CheckReport } from './site-issues';
import type { SiteChecks } from './site-checks.svelte';

export const ASK_DELAY_MS = 1200;
export const HEARD = new Set([BRIDGE_READY, LINKS, CHECKED, LINKS_CHECKED]);

export enum Look {
  Keep = 'keep',
  Fresh = 'fresh'
}

export type Owner = { key: string; route: string };

type Deps = { checks: SiteChecks; post: (win: Window, message: Record<string, unknown>) => void; settled: (win: Window) => void };

export function siteDriver({ checks, post, settled }: Deps) {
  const timers = new Map<Window, ReturnType<typeof setTimeout>>();
  const waiting = new Map<Window, number>();

  function ask(win: Window, look = Look.Keep) {
    clearTimeout(timers.get(win));
    timers.set(win, setTimeout(() => (timers.delete(win), post(win, { type: CHECK, rules: bridgeRules(), ...(look === Look.Fresh ? { fresh: true } : {}) })), ASK_DELAY_MS));
  }

  function reported(win: Window, report: CheckReport, owner: Owner) {
    checks.heard(owner.key, owner.route, report);
    const paths = checks.missing(report);
    if (paths.length === 0) {
      waiting.get(win) === undefined && settled(win);
      return;
    }
    checks.asked(paths);
    waiting.set(win, (waiting.get(win) ?? 0) + 1);
    post(win, { type: CHECK_LINKS, paths, concurrency: LIMITS.linkConcurrency });
  }

  function answered(win: Window, results: { path: string; status: number | null }[]) {
    checks.learned(results);
    const left = (waiting.get(win) ?? 1) - 1;
    left > 0 ? waiting.set(win, left) : waiting.delete(win);
    left > 0 || settled(win);
  }

  const HANDLERS: Record<string, (win: Window, data: Record<string, any>, owner: Owner) => void> = {
    [BRIDGE_READY]: (win) => ask(win),
    [LINKS]: (win) => ask(win),
    [CHECKED]: (win, data, owner) => reported(win, data.report, owner),
    [LINKS_CHECKED]: (win, data) => answered(win, data.results)
  };

  return { ask, heard: (win: Window, data: Record<string, any>, owner: Owner) => HANDLERS[data?.type]?.(win, data, owner) };
}
