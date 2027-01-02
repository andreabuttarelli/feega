import { ProposalState, type Proposal, type Thread } from '../transport/types';
import { listed } from './chat-list';
import { ChatStatus, statusOf } from './status';

export type HomeRow = { thread: Thread; status: ChatStatus; line: string; unstarted?: boolean };

const reviewLine = (count: number): string => `${count} ${count === 1 ? 'change' : 'changes'} to review`;

export const START_LINE = 'Start here';

const NO_PROJECT_LINE = 'no project';

export const whereOf = ({ project, place }: Pick<Thread, 'project' | 'place'>): string => (project === '' ? NO_PROJECT_LINE : [project, place].filter(Boolean).join(', '));

const QUESTION = 'Asks you a question';

const readyFor = (chat: string, proposals: Proposal[]): number => proposals.filter((proposal) => proposal.chat === chat && proposal.state === ProposalState.Ready).length;

const rowOf = (thread: Thread, proposals: Proposal[]): HomeRow => {
  const ready = readyFor(thread.id, proposals);
  const status = statusOf({ running: thread.running, waiting: thread.waiting === true || ready > 0 });

  if (thread.waiting) {
    return { thread, status, line: thread.last || QUESTION };
  }

  const said = thread.last || (thread.running ? '' : START_LINE);

  return { thread, status, line: ready > 0 ? reviewLine(ready) : said };
};

const newest = (a: HomeRow, b: HomeRow): number => b.thread.updatedAt - a.thread.updatedAt;

export function homeOf(all: Thread[], proposals: Proposal[], project: string | null, query: string): HomeRow[] {
  const rows = listed(all, project, query).map((thread) => rowOf(thread, proposals)).sort(newest);

  if (query.trim() !== '') {
    return rows;
  }

  return [...rows.filter((row) => row.status === ChatStatus.NeedsYou), ...rows.filter((row) => row.status !== ChatStatus.NeedsYou)];
}
