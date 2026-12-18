import type { Entered } from '../host/agent-runs/entry';
import type { RunView } from '../host/agent-runs/run-view';

const FALLBACK_AGENT = 'the agent';

export function switchMessage(run: string | null, runs: Pick<RunView, 'id' | 'agent'>[], entered: Entered | null): string {
  if (run !== null) {
    return `Following ${runs.find((candidate) => candidate.id === run)?.agent ?? FALLBACK_AGENT}…`;
  }

  return entered ? 'Back to your branch…' : 'Switching…';
}

export function switchAgent(run: string | null, runs: Pick<RunView, 'id' | 'agent'>[], entered: Entered | null): string {
  const followed = run === null ? entered?.agent : runs.find((candidate) => candidate.id === run)?.agent;

  return followed ?? FALLBACK_AGENT;
}
