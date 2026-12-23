import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import { ProposalState } from '../host/proposals/proposal';
import type { DeckTake } from './review-deck';

export const RUN_SIGNAL = 'agent-run';

const REVIEWABLE = [RunStatus.Review, RunStatus.Conflict];

const ROOT_ROUTE = '/';

export const isRunTake = (take: DeckTake): boolean => take.proposal.signal.kind === RUN_SIGNAL;

export const reviewableRuns = (runs: RunView[]): RunView[] => runs.filter((run) => REVIEWABLE.includes(run.status));

export const runTake = (run: RunView): DeckTake => ({
  proposal: { id: run.id, agent: run.agent, project: '', route: ROOT_ROUTE, line: run.summary || run.prompt, variant: run.id, signal: { kind: RUN_SIGNAL, fingerprint: run.id }, state: ProposalState.Ready, at: '' },
  shape: { routes: [ROOT_ROUTE], files: run.files.length },
  run: { pr: run.pr, prompt: run.prompt, summary: run.summary, files: run.files.map((file) => file.path) }
});

const LINE_OF: Record<RunStatus, (run: RunView) => string> = {
  [RunStatus.Working]: (run) => `${run.agent} is working in its own worktree.`,
  [RunStatus.Review]: (run) => [run.summary || 'Ready for review.', run.note].filter(Boolean).join(' '),
  [RunStatus.Applying]: () => 'Being applied.',
  [RunStatus.Conflict]: (run) => run.note ?? `Conflicts in ${run.conflicts.join(', ')}.`,
  [RunStatus.Failed]: (run) => run.note ?? 'Could not be applied.',
  [RunStatus.Interrupted]: (run) => run.note ?? 'Stopped before it finished.'
};

export const runLine = (run: RunView): string => LINE_OF[run.status](run);
