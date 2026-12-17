import { ProposalState, type Proposal } from '../host/proposals/proposal';
import type { ProposalRequest } from '../host/signals/gate';

export enum Period {
  Today = 'today',
  Week = 'week'
}

export type SummaryItem = { label: string; route: string; at: string | null; proposal: string | null };

export type AgentRow = { agent: string; accepted: number; discarded: number; review: number; suggestions: SummaryItem[]; recent: SummaryItem[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

const SINCE: Record<Period, (now: number) => number> = {
  [Period.Today]: (now) => new Date(now).setHours(0, 0, 0, 0),
  [Period.Week]: (now) => now - WEEK_MS
};

const when = (proposal: Proposal): string => proposal.decidedAt ?? proposal.at;

export function summaryOf(ready: Proposal[], decided: Proposal[], suggestions: ProposalRequest[], period: Period, now: number): AgentRow[] {
  const since = SINCE[period](now);
  const rows = new Map<string, AgentRow>();
  const rowOf = (agent: string): AgentRow => {
    const row = rows.get(agent) ?? { agent, accepted: 0, discarded: 0, review: 0, suggestions: [], recent: [] };
    rows.set(agent, row);

    return row;
  };

  for (const proposal of [...ready, ...decided].filter((p) => Date.parse(when(p)) >= since)) {
    const row = rowOf(proposal.agent);
    row.recent.push({ label: proposal.line, route: proposal.route, at: when(proposal), proposal: proposal.id });
    if (proposal.state === ProposalState.Ready) {
      row.review += 1;
    } else if (proposal.state === ProposalState.Accepted) {
      row.accepted += 1;
    } else {
      row.discarded += 1;
    }
  }

  for (const request of suggestions) {
    rowOf(request.agent).suggestions.push({ label: request.signal.kind.replaceAll('-', ' '), route: request.signal.route, at: null, proposal: null });
  }

  return [...rows.values()].sort((a, b) => a.agent.localeCompare(b.agent));
}

export function ago(at: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / MINUTE_MS));
  if (minutes < 1) {
    return 'now';
  }
  if (minutes < HOUR_MINUTES) {
    return `${minutes}m`;
  }

  return minutes < DAY_MINUTES ? `${Math.round(minutes / HOUR_MINUTES)}h` : `${Math.round(minutes / DAY_MINUTES)}d`;
}
