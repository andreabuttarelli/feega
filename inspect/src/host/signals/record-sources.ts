import { AuditState, DesignSeverity, type DesignAudit, type DesignAuditResult } from '../design-audit/design-audit';
import { loadFlows } from '../flow-files';
import type { ReplayReport } from '../flow-record';
import { recordReading } from './readings';
import { FlowState } from './signal';

const HOME = '/';
const PAGEVIEW = 'pageview';
const DYNAMIC = /[[:*]/;
const PAGEVIEW_QUERY = "SELECT properties.$pathname AS path, count() AS views FROM events WHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY GROUP BY path";

export const POSTHOG_TOOL = 'POSTHOG_RUN_QUERY';

export type RunTool = (tool: string, args: Record<string, unknown>) => Promise<unknown>;

const pathOf = (url: string | undefined): string => {
  try {
    return url ? new URL(url).pathname : HOME;
  } catch {
    return HOME;
  }
};

export async function recordReplay(root: string, slug: string, report: ReplayReport, at: number): Promise<void> {
  const found = (await loadFlows(root)).find((one) => one.flow.slug === slug);
  if (!found || report.error) {
    return;
  }

  await recordReading(root, 'flows', [{ slug, route: found.flow.start, state: report.failure ? FlowState.Broken : FlowState.Passed }], at);
}

export async function recordAudit(root: string, url: string | undefined, result: DesignAuditResult, at: number): Promise<void> {
  if (result.state !== AuditState.Ready) {
    return;
  }

  const route = pathOf(url);
  const errors = result.findings.filter((finding) => finding.severity === DesignSeverity.Error).length;

  await recordReading(root, 'failing', [{ route, count: errors }], at);
  if (result.score) {
    await recordReading(root, 'scores', [{ route, now: result.score.score, before: null }], at);
  }
}

const viewedPaths = (answer: unknown): string[] | null => {
  const rows = (answer as { results?: unknown } | null)?.results;

  return Array.isArray(rows) ? rows.flatMap((row) => (Array.isArray(row) && typeof row[0] === 'string' ? [row[0]] : [])) : null;
};

export async function recordAnalytics(root: string, routes: string[], run: RunTool, at: number): Promise<void> {
  const answer = await run(POSTHOG_TOOL, { query: PAGEVIEW_QUERY }).catch(() => null);
  const viewed = viewedPaths(answer);
  if (viewed === null) {
    return;
  }

  await recordReading(root, 'untracked', routes.filter((route) => !DYNAMIC.test(route) && !viewed.includes(route)).map((route) => ({ route, action: PAGEVIEW })), at);
}

export const replayRecorded = (root: string, replay: (slug: string) => Promise<ReplayReport>) => async (slug: string): Promise<ReplayReport> => {
  const report = await replay(slug);
  await recordReplay(root, slug, report, Date.now()).catch(() => undefined);

  return report;
};

export const auditRecorded = (root: string, audit: DesignAudit): DesignAudit => ({
  async run(scope, url) {
    const result = await audit.run(scope, url);
    await recordAudit(root, url, result, Date.now()).catch(() => undefined);

    return result;
  }
});
