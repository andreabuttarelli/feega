import type { ReportSummary } from '../host/report-nudge';
import { RULES, severityRank, type Issue, type PageProblems } from './site-issues';

export const REPORT_TOP = 3;

export type ReportItem = { page: PageProblems; issue: Issue };

export type ProjectReport = { pages: number; total: number; top: ReportItem[] };

export function projectReport(pages: PageProblems[]): ProjectReport | null {
  if (pages.length === 0 || pages.some((page) => !page.checked)) {
    return null;
  }
  const items = pages.flatMap((page) => page.issues.map((issue) => ({ page, issue })));
  const top = [...items].sort((a, b) => severityRank(b.issue.severity) - severityRank(a.issue.severity)).slice(0, REPORT_TOP);

  return { pages: pages.length, total: items.length, top };
}

export function reportSummary({ total, top }: ProjectReport): ReportSummary {
  const [first] = top;

  return { total, page: first?.page.route ?? '', reason: first ? RULES[first.issue.kind].label : '' };
}
