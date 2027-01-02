import { randomUUID } from 'node:crypto';
import { governanceReader } from '../governance/config';
import { storedSpend } from '../governance/spend-store';
import { loadRoutines, loadRuns } from '../routines/store';
import { signalKey, type ProposalRequest } from '../signals/gate';
import { askFirst, type AskFirst } from './ask-first';
import { fileBook } from './book';
import { Reach } from '../../agents/agent-state';
import { reachRefusal } from '../agent-reach';
import { Starter, type Offer, type Runners } from './starters';

const ID_CHARS = 8;

const ANSWERED_IN_EDITOR = (): Promise<void> => Promise.reject(new Error('Answer in the editor.'));

export const EDITOR_ONLY: Runners = { task: ANSWERED_IN_EDITOR, wake: ANSWERED_IN_EDITOR, routine: ANSWERED_IN_EDITOR };

export type AskHost = {
  root: () => string;
  run: Runners;
  now?: () => number;
  say?: (agent: string, text: string) => Promise<boolean | string>;
  notify?: (agent: string, text: string) => Promise<void>;
  usage?: (agent: string) => number[];
  quiet?: () => boolean;
};

export async function routineTokens(root: string, agent: string): Promise<number[]> {
  const routines = await loadRoutines(root);
  const runs = await Promise.all(routines.filter((one) => one.agent === agent).map((one) => loadRuns(root, one.id)));

  return runs.flat().flatMap((run) => (run.tokens ? [run.tokens] : []));
}

export function remainingTokens(root: () => string, now: () => number): () => number | null {
  const spend = storedSpend(root, now);
  const limits = governanceReader(root);

  return () => {
    const cap = limits().limits.project.tokens;

    return cap === undefined ? null : Math.max(0, cap - spend.today().project.tokens);
  };
}

export function askHost({ root, run, now = Date.now, say, notify, usage, quiet }: AskHost): AskFirst {
  const left = remainingTokens(root, now);

  return askFirst({
    book: fileBook(root),
    history: async (agent) => [...(await routineTokens(root(), agent)), ...(usage?.(agent) ?? [])],
    remaining: async () => left(),
    say,
    notify,
    quiet,
    run,
    mayStart: async (agent) => (await reachRefusal(root(), agent, Reach.StartsAlone)) === null,
    now,
    newId: () => randomUUID().slice(0, ID_CHARS)
  });
}

export const signalOffer = (request: ProposalRequest): Offer => ({
  starter: Starter.Signal,
  agent: request.agent,
  findings: [{ key: signalKey(request.signal), text: `${request.signal.kind.replace(/-/g, ' ')} on ${request.signal.route}`, route: request.signal.route }],
  payload: { request }
});
