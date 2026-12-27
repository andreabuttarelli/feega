import { NavTargetKind, type NavTarget } from '../host/nav/nav-spec';

export enum Signal {
  Opened = 'opened',
  Rows = 'rows'
}

export type Candidate = { target: NavTarget; label: string; count: number };

export type Observed = { opens: Candidate[]; tables: Candidate[] };

export type Proposal = { signal: Signal; target: NavTarget; label: string; line: string };

type SignalRow = { threshold: number; pool: (observed: Observed) => Candidate[]; line: (candidate: Candidate) => string };

export const SIGNALS: Record<Signal, SignalRow> = {
  [Signal.Opened]: { threshold: 3, pool: (observed) => observed.opens, line: (one) => `You opened ${one.label} ${one.count} times.` },
  [Signal.Rows]: { threshold: 1, pool: (observed) => observed.tables, line: (one) => `${one.label} has ${one.count} ${one.count === 1 ? 'row' : 'rows'}.` }
};

export const MIN_SESSIONS = 2;
export const DAY_MS = 24 * 60 * 60 * 1000;

export type Memory = { lastAt: number; declined: Signal[]; pinned: string[]; sessions: number; opens: Record<string, number> };

export const EMPTY_MEMORY: Memory = { lastAt: 0, declined: [], pinned: [], sessions: 0, opens: {} };

export type Moment = { now: number; working: boolean };

export const targetKey = (target: NavTarget) => `${target.kind}:${target.id}`;

const allowed = (memory: Memory, moment: Moment): boolean => !moment.working && memory.sessions >= MIN_SESSIONS && moment.now - memory.lastAt >= DAY_MS;

export function nextProposal(observed: Observed, memory: Memory, moment: Moment, pinned: NavTarget[]): Proposal | null {
  if (!allowed(memory, moment)) {
    return null;
  }
  const taken = new Set([...memory.pinned, ...pinned.map(targetKey)]);
  for (const signal of Object.values(Signal)) {
    const row = SIGNALS[signal];
    if (memory.declined.includes(signal)) {
      continue;
    }
    const found = row.pool(observed).filter((one) => one.count >= row.threshold && !taken.has(targetKey(one.target))).sort((a, b) => b.count - a.count)[0];
    if (found) {
      return { signal, target: found.target, label: found.label, line: row.line(found) };
    }
  }

  return null;
}

export const candidatesOf = (opens: Record<string, number>, labels: Record<string, string>): Candidate[] =>
  Object.entries(opens).flatMap(([key, count]) => {
    const at = key.indexOf(':');
    const kind = Object.values(NavTargetKind).find((one) => one === key.slice(0, at));

    return kind && labels[key] ? [{ target: { kind, id: key.slice(at + 1) }, label: labels[key], count }] : [];
  });

const memoryKey = (project: string) => `feega.proposals.${project}`;

export function loadMemory(project: string): Memory {
  try {
    return { ...EMPTY_MEMORY, ...JSON.parse(localStorage.getItem(memoryKey(project)) ?? '{}') };
  } catch {
    return EMPTY_MEMORY;
  }
}

export function saveMemory(project: string, memory: Memory) {
  try {
    localStorage.setItem(memoryKey(project), JSON.stringify(memory));
  } catch {
    return;
  }
}
