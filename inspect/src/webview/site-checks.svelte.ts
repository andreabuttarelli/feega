import { isNotFound, type PageRow } from './pages';
import { issueKey, marksOf, type FrameMarks } from './check-markers';
import { LIMITS, PageOrder, issuesOfReport, mergeIssues, pageProblems, type CheckReport, type Issue, type PageProblems } from './site-issues';

type Heard = { route: string; report: CheckReport };

const FAILED_STATUS = 400;
export const ASKING_TTL_MS = 10000;

const canOpen = (row: PageRow) => !row.dynamic || row.examples.length > 0;

const routeOfKey = (key: string) => key.slice(0, key.lastIndexOf('::'));

const LEFT_KEY = 'feega.alerts.left';
const LEFT_KEPT = 500;

function leftBefore(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LEFT_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function siteChecksState() {
  const state = $state({ gated: [] as string[], heard: {} as Record<string, Heard>, statuses: {} as Record<string, number | null>, changed: [] as string[], silent: [] as string[], asking: {} as Record<string, number>, ignored: leftBefore(), markers: true, order: PageOrder.Canvas, quiet: false });

  const issuesOf = (report: CheckReport) => issuesOfReport(report, { statuses: state.statuses }).filter((issue) => !state.ignored.includes(issueKey(issue)));

  function heard(key: string, route: string, report: CheckReport) {
    state.heard = { ...state.heard, [key]: { route, report } };
  }

  function learned(results: { path: string; status: number | null }[]) {
    state.statuses = { ...state.statuses, ...Object.fromEntries(results.map(({ path, status }) => [path, status])) };
    state.asking = Object.fromEntries(Object.entries(state.asking).filter(([path]) => !results.some((r) => r.path === path)));
  }

  const stale = (path: string) => !(path in state.asking) || Date.now() - state.asking[path] > ASKING_TTL_MS;

  const missing = (report: CheckReport): string[] => [...new Set(report.links.map((link) => link.path))].filter((path) => !(path in state.statuses) && stale(path));

  function forgetAsking() {
    state.asking = {};
  }

  function asked(paths: string[]) {
    state.asking = { ...state.asking, ...Object.fromEntries(paths.map((path) => [path, Date.now()])) };
  }

  function gated(route: string) {
    state.gated = [...new Set([...state.gated, route])];
  }

  function unanswered(route: string) {
    state.silent = [...new Set([...state.silent, route])];
  }

  function touched(routes: string[]) {
    state.silent = state.silent.filter((route) => !routes.includes(route));
    state.heard = Object.fromEntries(Object.entries(state.heard).filter(([key]) => !routes.includes(routeOfKey(key))));
    state.statuses = Object.fromEntries(Object.entries(state.statuses).filter(([, status]) => status !== null && status < FAILED_STATUS));
    state.changed = [...new Set([...state.changed, ...routes])];
  }

  const phoned = (): string[] => [...new Set(Object.values(state.heard).filter((one) => one.report.viewport.w <= LIMITS.phoneWidth).map((one) => one.route))];

  const changedRoutes = (): string[] => state.changed;

  function seen(route: string) {
    state.changed = state.changed.filter((one) => one !== route);
  }

  function problems(rows: PageRow[]): PageProblems[] {
    if (state.quiet) {
      return [];
    }

    return rows.filter((row) => canOpen(row) && !isNotFound(row.route)).map((row) => {
      const reports = Object.values(state.heard).filter((one) => one.route === row.route && !isNotFound(one.report.path));
      const issues = mergeIssues(reports.map(({ report }) => issuesOf(report)));

      return pageProblems(row.route, reports.at(-1)?.report.path ?? row.route, issues, { checked: state.silent.includes(row.route) || reports.some(({ report }) => report.viewport.w <= LIMITS.phoneWidth), changed: state.changed.includes(row.route) });
    });
  }

  function marksFor(key: string): { marks: FrameMarks; width: number } | null {
    const one = state.heard[key];

    return one ? { marks: marksOf(one.report, issuesOf(one.report)), width: one.report.viewport.w } : null;
  }

  function ignore(issue: Issue) {
    state.ignored = [...state.ignored, issueKey(issue)];
  }

  function leave(issue: Issue) {
    ignore(issue);
    try {
      localStorage.setItem(LEFT_KEY, JSON.stringify(state.ignored.slice(-LEFT_KEPT)));
    } catch {
      return;
    }
  }

  return {
    gated,
    get gatedCount() {
      return state.gated.length;
    },
    get reports() {
      return state.heard;
    },
    get markers() {
      return state.markers;
    },
    set markers(on: boolean) {
      state.markers = on;
    },
    marksFor,
    ignore,
    leave,
    get quiet() {
      return state.quiet;
    },
    set quiet(on: boolean) {
      state.quiet = on;
    },
    get order() {
      return state.order;
    },
    set order(order: PageOrder) {
      state.order = order;
    },
    heard,
    learned,
    missing,
    asked,
    forgetAsking,
    touched,
    unanswered,
    seen,
    phoned,
    changedRoutes,
    problems
  };
}

export type SiteChecks = ReturnType<typeof siteChecksState>;

export const siteChecks = siteChecksState();
