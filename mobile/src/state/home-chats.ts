import { ProposalState, type Proposal, type Thread } from '../transport/types';
import { listed } from './chat-list';
import { ChatStatus, statusOf } from './status';

export type HomeRow = { thread: Thread; status: ChatStatus; line: string };

export type Home = { top: HomeRow[]; rows: HomeRow[] };

export const MAX_TOP = 3;
const MIN_TOP = 2;

const reviewLine = (count: number): string => `${count} ${count === 1 ? 'change' : 'changes'} to review`;

const QUESTION = 'Asks you a question';

const readyFor = (chat: string, proposals: Proposal[]): number => proposals.filter((proposal) => proposal.chat === chat && proposal.state === ProposalState.Ready).length;

const rowOf = (thread: Thread, proposals: Proposal[]): HomeRow => {
  const ready = readyFor(thread.id, proposals);
  const status = statusOf({ running: thread.running, waiting: thread.waiting === true || ready > 0 });

  if (thread.waiting) {
    return { thread, status, line: thread.last || QUESTION };
  }

  return { thread, status, line: ready > 0 ? reviewLine(ready) : thread.last };
};

const newest = (a: HomeRow, b: HomeRow): number => b.thread.updatedAt - a.thread.updatedAt;

export function homeOf(all: Thread[], proposals: Proposal[], project: string | null, query: string): Home {
  const rows = listed(all, project, query).map((thread) => rowOf(thread, proposals)).sort(newest);

  if (query.trim() !== '') {
    return { top: [], rows };
  }

  const needs = rows.filter((row) => row.status === ChatStatus.NeedsYou);
  const rest = rows.filter((row) => row.status !== ChatStatus.NeedsYou);

  const top = needs.length < MIN_TOP ? [] : needs.slice(0, MAX_TOP);

  return { top, rows: [...needs.slice(top.length), ...rest] };
}
