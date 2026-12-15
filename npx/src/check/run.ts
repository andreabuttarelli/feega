import { issuesOfReport, mergeIssues, pageProblems, type CheckReport, type PageProblems } from '../../../inspect/src/webview/site-issues';
import { routesToCheck } from './routes';

export enum Screen {
  Desktop = 'desktop',
  Phone = 'phone'
}

export const SCREENS: Record<Screen, { width: number; height: number }> = {
  [Screen.Desktop]: { width: 1280, height: 800 },
  [Screen.Phone]: { width: 390, height: 844 }
};

export type Probe = { look: (url: string, screen: Screen) => Promise<CheckReport> };

export type Statuses = (paths: string[]) => Promise<{ path: string; status: number | null }[]>;

type Site = { base: string; routes: string[]; probe: Probe; statuses: Statuses };

const lookAtRoute = (site: Site, route: string): Promise<CheckReport[]> => Promise.all(Object.values(Screen).map((screen) => site.probe.look(new URL(route, site.base).href, screen)));

async function pageOf(site: Site, route: string, reports: CheckReport[]): Promise<PageProblems> {
  const paths = reports.flatMap((report) => report.links.map((link) => link.path));
  const statuses = Object.fromEntries((await site.statuses(paths)).map(({ path, status }) => [path, status]));
  const issues = mergeIssues(reports.map((report) => issuesOfReport(report, { statuses })));

  return pageProblems(route, route, issues, { checked: true, changed: false });
}

export async function checkSite(site: Site): Promise<PageProblems[]> {
  const home = site.routes.length ? null : await site.probe.look(new URL('/', site.base).href, Screen.Desktop);
  const routes = routesToCheck({ given: site.routes, found: home?.links.map((link) => link.path) ?? [] });
  const pages: PageProblems[] = [];
  for (const route of routes) {
    pages.push(await pageOf(site, route, await lookAtRoute(site, route)));
  }

  return pages;
}
