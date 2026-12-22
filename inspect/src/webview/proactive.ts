import type { ProjectReport, ReportItem } from './project-report';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { Group, RULES, Severity } from './site-issues';

export const RUNS_PER_DAY = 3;

export const FIXES_PER_RUN = 10;

export type Ledger = { day: string; runs: Record<string, number>; keys: string[] };

export type FixRun = { agent: string; fixes: ReportItem[]; queued: number };

const AGENT_WORTHY = new Set<Severity>([Severity.Error, Severity.Warning]);

export const fixKey = ({ page, issue }: ReportItem): string => `${page.route}|${issue.kind}|${issue.src ?? ''}|${issue.message}`;

const runsOn = (ledger: Ledger, agent: string, today: string): number => (ledger.day === today ? (ledger.runs[agent] ?? 0) : 0);

const AGENT_OF_GROUP: Record<Group, string> = {
  [Group.Design]: QUICK_ASK_SLUG,
  [Group.Errors]: 'developer',
  [Group.Mobile]: 'developer',
  [Group.Links]: 'seo-geo'
};

export function agentFor({ issue }: ReportItem, team: string[] = Object.values(AGENT_OF_GROUP)): string {
  const agent = AGENT_OF_GROUP[RULES[issue.kind].group];

  return team.includes(agent) ? agent : QUICK_ASK_SLUG;
}

export function nextRuns(report: ProjectReport, ledger: Ledger, today: string, team?: string[]): FixRun[] {
  const tried = new Set(ledger.keys);
  const waiting = report.top.filter((item) => AGENT_WORTHY.has(item.issue.severity) && !tried.has(fixKey(item)));
  const byAgent = Map.groupBy(waiting, (item) => agentFor(item, team));

  return [...byAgent]
    .filter(([agent]) => runsOn(ledger, agent, today) < RUNS_PER_DAY)
    .map(([agent, items]) => ({ agent, fixes: items.slice(0, FIXES_PER_RUN), queued: Math.max(items.length - FIXES_PER_RUN, 0) }));
}

export function ledgerAfter(ledger: Ledger, started: FixRun[], today: string): Ledger {
  const runs = Object.fromEntries(started.map(({ agent }) => [agent, runsOn(ledger, agent, today) + 1]));
  const kept = ledger.day === today ? ledger.runs : {};
  const keys = started.flatMap((run) => run.fixes.map(fixKey));

  return { day: today, runs: { ...kept, ...runs }, keys: [...new Set([...ledger.keys, ...keys])] };
}

export const ledgerOf = (saved: { day: string; runs?: Record<string, number>; keys: string[] } | undefined, fallback: Ledger): Ledger => (saved ? { day: saved.day, runs: saved.runs ?? {}, keys: saved.keys } : fallback);

export const providerOf = (open: string | null, agents: { id: string; installed: boolean }[]): string | null => open ?? agents.find((agent) => agent.installed)?.id ?? null;

export const fixBatch = (runs: FixRun[], busy: number): FixRun[] => (busy > 0 ? [] : runs.slice(0, 1));
