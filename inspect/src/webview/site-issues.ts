import { designIssues, type DesignFacts } from './design-issues';
import { px } from './px';
export enum Severity {
  Error = 'error',
  Warning = 'warning',
  Info = 'info'
}

export enum PageOrder {
  Canvas = 'canvas',
  Problems = 'problems'
}

export enum Group {
  Links = 'links',
  Errors = 'errors',
  Mobile = 'mobile',
  Design = 'design'
}

export enum IssueKind {
  LinkBroken = 'link-broken',
  LinkUnreachable = 'link-unreachable',
  Exception = 'exception',
  Console = 'console',
  Resource = 'resource',
  RequestServer = 'request-server',
  RequestClient = 'request-client',
  RequestFailed = 'request-failed',
  PageOverflow = 'page-overflow',
  ElementOverflow = 'element-overflow',
  TextClipped = 'text-clipped',
  TitleLong = 'title-long',
  PrimaryCrowd = 'primary-crowd',
  FontsMany = 'fonts-many',
  SizesMany = 'sizes-many',
  CopySlop = 'copy-slop',
  ImageNoAlt = 'image-no-alt',
  TapSmall = 'tap-small',
  ViewportTied = 'viewport-tied'
}

export type Rule = { severity: Severity; group: Group; label: string; many: string; threshold: number | null };

export const RULES: Record<IssueKind, Rule> = {
  [IssueKind.LinkBroken]: { severity: Severity.Error, group: Group.Links, label: 'Broken link', many: 'Broken links', threshold: null },
  [IssueKind.LinkUnreachable]: { severity: Severity.Warning, group: Group.Links, label: 'Link that did not answer', many: 'Links that did not answer', threshold: null },
  [IssueKind.Exception]: { severity: Severity.Error, group: Group.Errors, label: 'Uncaught error', many: 'Uncaught errors', threshold: null },
  [IssueKind.Console]: { severity: Severity.Warning, group: Group.Errors, label: 'Console error', many: 'Console errors', threshold: null },
  [IssueKind.Resource]: { severity: Severity.Warning, group: Group.Errors, label: 'File that failed to load', many: 'Files that failed to load', threshold: null },
  [IssueKind.RequestServer]: { severity: Severity.Error, group: Group.Errors, label: 'Request failed on the server', many: 'Requests that failed on the server', threshold: null },
  [IssueKind.RequestClient]: { severity: Severity.Warning, group: Group.Errors, label: 'Request refused', many: 'Requests refused', threshold: null },
  [IssueKind.RequestFailed]: { severity: Severity.Warning, group: Group.Errors, label: 'Request without an answer', many: 'Requests without an answer', threshold: null },
  [IssueKind.PageOverflow]: { severity: Severity.Error, group: Group.Mobile, label: 'Page scrolls sideways on a phone', many: 'Pages that scroll sideways on a phone', threshold: 2 },
  [IssueKind.ElementOverflow]: { severity: Severity.Warning, group: Group.Mobile, label: 'Element sticks out on a phone', many: 'Elements that stick out on a phone', threshold: 2 },
  [IssueKind.TextClipped]: { severity: Severity.Warning, group: Group.Mobile, label: 'Text cut off on a phone', many: 'Texts cut off on a phone', threshold: 2 },
  [IssueKind.TitleLong]: { severity: Severity.Warning, group: Group.Design, label: 'Main title too long', many: 'Main titles too long', threshold: 10 },
  [IssueKind.PrimaryCrowd]: { severity: Severity.Warning, group: Group.Design, label: 'Several main buttons side by side', many: 'Groups of main buttons side by side', threshold: 1 },
  [IssueKind.FontsMany]: { severity: Severity.Info, group: Group.Design, label: 'Too many fonts', many: 'Pages with too many fonts', threshold: 2 },
  [IssueKind.SizesMany]: { severity: Severity.Info, group: Group.Design, label: 'Too many text sizes', many: 'Pages with too many text sizes', threshold: 8 },
  [IssueKind.CopySlop]: { severity: Severity.Info, group: Group.Design, label: 'Filler words', many: 'Texts with filler words', threshold: null },
  [IssueKind.ImageNoAlt]: { severity: Severity.Warning, group: Group.Design, label: 'Image without a description', many: 'Images without a description', threshold: null },
  [IssueKind.TapSmall]: { severity: Severity.Warning, group: Group.Design, label: 'Tap target smaller than a finger', many: 'Tap targets smaller than a finger', threshold: 44 },
  [IssueKind.ViewportTied]: { severity: Severity.Error, group: Group.Design, label: 'Height tied to the screen height', many: 'Heights tied to the screen height', threshold: null }
};

export const LIMITS = { phoneWidth: 480, elements: 5, links: 200, linkConcurrency: 3 };

const SEVERITY_RANK: Record<Severity, number> = { [Severity.Error]: 2, [Severity.Warning]: 1, [Severity.Info]: 0 };

export const severityRank = (severity: Severity): number => SEVERITY_RANK[severity];

export const worstFirst = <T extends { severity: Severity }>(items: T[]): T[] => [...items].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

export const worstOnTop = <T>(items: T[], severityOf: (item: T) => Severity): T[] => [...items].sort((a, b) => severityRank(severityOf(a)) - severityRank(severityOf(b)));

const SERVER_STATUS = 500;
const FAILED_STATUS = 400;

export type ErrorItem = { kind: string; message: string; count: number; src: string | null; status?: number };
export type LinkSite = { path: string; src: string | null; text: string };
export type Spill = { src: string | null; tag: string; overflow: number };
export type Clip = Spill & { text: string };
export type Box = { x: number; y: number; w: number; h: number };
export type CheckReport = {
  path: string;
  viewport: { w: number; h: number };
  errors: ErrorItem[];
  links: LinkSite[];
  overflow: { page: { scrollWidth: number; width: number } | null; elements: Spill[] };
  clipped: Clip[];
  design?: DesignFacts;
  boxes?: Record<string, Box>;
};

export type Issue = { kind: IssueKind; severity: Severity; message: string; src: string | null; count: number };

export type Context = { statuses: Record<string, number | null> };

export const bridgeRules = () => ({
  tolerance: Math.min(...Object.values(RULES).flatMap((rule) => (rule.group === Group.Mobile && rule.threshold !== null ? [rule.threshold] : []))),
  maxElements: LIMITS.elements,
  linkCap: LIMITS.links
});

const issueOf = (kind: IssueKind, message: string, src: string | null, count = 1): Issue => ({ kind, severity: RULES[kind].severity, message, src, count });

function requestKind(item: ErrorItem): IssueKind {
  if (item.status === undefined) {
    return IssueKind.RequestFailed;
  }

  return item.status >= SERVER_STATUS ? IssueKind.RequestServer : IssueKind.RequestClient;
}

const ERROR_KINDS: Record<string, (item: ErrorItem) => IssueKind> = {
  exception: () => IssueKind.Exception,
  console: () => IssueKind.Console,
  resource: () => IssueKind.Resource,
  request: requestKind
};

const errorIssues = (items: ErrorItem[]): Issue[] => items.flatMap((item) => (ERROR_KINDS[item.kind] ? [issueOf(ERROR_KINDS[item.kind](item), item.message, item.src, item.count)] : []));

function linkIssue(site: LinkSite, { statuses }: Context): Issue | null {
  const name = site.text === '' ? 'Link' : site.text;
  const status = statuses[site.path];
  const goes = `${name} goes to ${site.path}`;
  if (status !== undefined && status !== null && status >= FAILED_STATUS) {
    return issueOf(IssueKind.LinkBroken, `${goes}: ${status}`, site.src);
  }

  return status === null ? issueOf(IssueKind.LinkUnreachable, `${goes}: no answer`, site.src) : null;
}

const linkIssues = (sites: LinkSite[], context: Context): Issue[] => sites.flatMap((site) => linkIssue(site, context) ?? []);

function mobileIssues(report: CheckReport): Issue[] {
  if (report.viewport.w > LIMITS.phoneWidth) {
    return [];
  }
  const { page, elements } = report.overflow;
  const wide = page !== null && page.scrollWidth - page.width > (RULES[IssueKind.PageOverflow].threshold ?? 0);

  return [
    ...(wide ? [issueOf(IssueKind.PageOverflow, `The page scrolls sideways: ${px(page.scrollWidth)}px wide on a ${px(page.width)}px screen`, null)] : []),
    ...elements.filter((e) => e.overflow > (RULES[IssueKind.ElementOverflow].threshold ?? 0)).map((e) => issueOf(IssueKind.ElementOverflow, `<${e.tag}> sticks out ${px(e.overflow)}px past the screen`, e.src)),
    ...report.clipped.filter((c) => c.overflow > (RULES[IssueKind.TextClipped].threshold ?? 0)).map((c) => issueOf(IssueKind.TextClipped, `<${c.tag}> cuts off its text: "${c.text}"`, c.src))
  ];
}

export function mergeIssues(lists: Issue[][]): Issue[] {
  const found = new Map<string, Issue>();
  for (const issue of lists.flat()) {
    const key = `${issue.kind}|${issue.message}|${issue.src}`;
    const known = found.get(key);
    found.set(key, known ? { ...known, count: Math.max(known.count, issue.count) } : issue);
  }

  return [...found.values()].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
}

export const issuesOfReport = (report: CheckReport, context: Context): Issue[] => mergeIssues([[...errorIssues(report.errors), ...linkIssues(report.links, context), ...mobileIssues(report), ...designIssues(report.design)]]);

export type PageProblems = { route: string; path: string; issues: Issue[]; count: number; worst: Severity | null; checked: boolean; changed: boolean };

export function pageProblems(route: string, path: string, issues: Issue[], state: { checked: boolean; changed: boolean }): PageProblems {
  const worst = issues.reduce<Severity | null>((top, issue) => (top === null || severityRank(issue.severity) > severityRank(top) ? issue.severity : top), null);

  return { route, path, issues, count: issues.length, worst, ...state };
}

export const sortByProblems = (pages: PageProblems[]): PageProblems[] =>
  pages
    .map((page, index) => ({ page, index }))
    .sort((a, b) => b.page.count - a.page.count || severityRank(b.page.worst ?? Severity.Info) - severityRank(a.page.worst ?? Severity.Info) || a.index - b.index)
    .map(({ page }) => page);
