import { AgentCheckout } from '../host/agent-runs/checkout';
import type { ProjectReport, ReportItem } from './project-report';
import { Severity } from './site-issues';

export const FIXES_PER_DAY = 3;

export type Ledger = { day: string; started: number; keys: string[] };

const AGENT_WORTHY = new Set<Severity>([Severity.Error, Severity.Warning]);

export const fixKey = ({ page, issue }: ReportItem): string => `${page.route}|${issue.kind}|${issue.src ?? ''}|${issue.message}`;

const spentOn = (ledger: Ledger, today: string): number => (ledger.day === today ? ledger.started : 0);

export function nextFixes(report: ProjectReport, ledger: Ledger, today: string): ReportItem[] {
  const room = FIXES_PER_DAY - spentOn(ledger, today);
  const tried = new Set(ledger.keys);

  return report.top.filter((item) => AGENT_WORTHY.has(item.issue.severity) && !tried.has(fixKey(item))).slice(0, Math.max(room, 0));
}

export function ledgerAfter(ledger: Ledger, started: ReportItem[], today: string): Ledger {
  return { day: today, started: spentOn(ledger, today) + started.length, keys: [...new Set([...ledger.keys, ...started.map(fixKey)])] };
}

export const providerOf = (open: string | null, agents: { id: string; installed: boolean }[]): string | null => open ?? agents.find((agent) => agent.installed)?.id ?? null;

const BATCH_OF: Record<AgentCheckout, (fixes: ReportItem[], busy: number) => ReportItem[]> = {
  [AgentCheckout.Worktree]: (fixes) => fixes,
  [AgentCheckout.Main]: (fixes, busy) => (busy > 0 ? [] : fixes.slice(0, 1))
};

export const fixBatch = (fixes: ReportItem[], checkout: AgentCheckout, busy: number): ReportItem[] => BATCH_OF[checkout](fixes, busy);
