import type { ReportSummary } from '../host/report-nudge';
import { RULES, severityRank, type Issue, type PageProblems } from './site-issues';

export const REPORT_TOP = 3;

export type ReportItem = { page: PageProblems; issue: Issue };

export type ProjectReport = { pages: number; checked: number; complete: boolean; total: number; top: ReportItem[] };

export function partialReport(pages: PageProblems[]): ProjectReport | null {
  const done = pages.filter((page) => page.checked);
  if (done.length === 0) {
    return null;
  }
  const items = done.flatMap((page) => page.issues.map((issue) => ({ page, issue })));
  const top = [...items].sort((a, b) => severityRank(b.issue.severity) - severityRank(a.issue.severity)).slice(0, REPORT_TOP);

  return { pages: pages.length, checked: done.length, complete: done.length === pages.length, total: items.length, top };
}

export function projectReport(pages: PageProblems[]): ProjectReport | null {
  const report = partialReport(pages);

  return report?.complete ? report : null;
}

export function reportSummary({ total, top }: ProjectReport): ReportSummary {
  const [first] = top;

  return { total, page: first?.page.route ?? '', reason: first ? RULES[first.issue.kind].label : '' };
}
