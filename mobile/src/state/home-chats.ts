import { ProposalState, type Proposal, type Thread } from '../transport/types';
import { listed } from './chat-list';
import { ChatStatus, statusOf } from './status';

export enum Group {
  NeedsYou = 'needs you',
  Working = 'working',
  Recent = 'recent'
}

export type HomeRow = { thread: Thread; status: ChatStatus; line: string };

export type Section = { group: Group | null; rows: HomeRow[] };

const ORDER = [Group.NeedsYou, Group.Working, Group.Recent];

const GROUP_OF: Record<ChatStatus, Group> = {
  [ChatStatus.NeedsYou]: Group.NeedsYou,
  [ChatStatus.Working]: Group.Working,
  [ChatStatus.Idle]: Group.Recent
};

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

export function sectionsOf(all: Thread[], proposals: Proposal[], project: string | null, query: string): Section[] {
  const rows = listed(all, project, query).map((thread) => rowOf(thread, proposals)).sort(newest);

  if (query.trim() !== '') {
    return rows.length > 0 ? [{ group: null, rows }] : [];
  }

  return ORDER.map((group) => ({ group, rows: rows.filter((row) => GROUP_OF[row.status] === group) })).filter((section) => section.rows.length > 0);
}
