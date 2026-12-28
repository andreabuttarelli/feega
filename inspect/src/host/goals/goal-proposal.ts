import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { changeGoals, isStale, GoalOp, GOAL_REVIEW_DAYS, type Goal, type GoalChange, type GoalRoutine } from '../../goals/goals';
import { billingOf, Billing, type AcpId } from '../ai/acp-agents';
import { dashboardStore } from '../data/dashboard-store';
import { forNewPage } from '../data/page-update';
import { parseDashboard } from '../data/dashboard-spec';
import type { DecisionBrief } from '../proposals/decision-brief';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { listProposals, saveProposal } from '../proposals/proposal-store';
import { compose } from '../routines/compose';
import { serializeRoutine, TRIGGERS, type Routine, type Trigger, type TriggerKind } from '../routines/routine';
import { loadRoutines } from '../routines/store';
import { GOALS_FILE, loadGoals, newGoalId, serializeGoals } from './goals-store';
import { appName } from '../../goals/app-name';

export const GOAL_SIGNAL = 'goal';
export const GOAL_VIEW = 'goals';

const ROUTINES_DIR = '.feega/routines';
const HOME = '/';
const ASKER = 'Feega';

export type Proposed = { ok: true; proposal: Proposal } | { ok: false; reason: string };

export type Resolved = { ok: true; proposal: Proposal } | { ok: false; reason: string };

type Clock = { now?: () => number };

const fingerprintOf = (change: GoalChange, goal: Goal | undefined): string => {
  const what = change.op === GoalOp.Review ? String(goal?.reviewedAt) : [change.text?.toLowerCase(), change.apps?.join(','), change.view?.id, change.routine?.name].filter(Boolean).join('|');

  return `${change.op}:${change.id ?? ''}:${what}`;
};

const HEADS: Record<GoalOp, (goal: string) => string> = {
  [GoalOp.Add]: (goal) => `New goal: ${goal}`,
  [GoalOp.Change]: (goal) => `Change a goal: ${goal}`,
  [GoalOp.Close]: (goal) => `Close this goal: ${goal}`,
  [GoalOp.Review]: (goal) => `Still valid? ${goal}`
};

const ON_YES: Record<GoalOp, string> = {
  [GoalOp.Add]: 'The goal joins the list.',
  [GoalOp.Change]: 'The goal is updated.',
  [GoalOp.Close]: 'The goal leaves the list.',
  [GoalOp.Review]: 'The goal stays and is not asked about again for a while.'
};

const costOf = (provider: string): string => (billingOf(provider as AcpId) === Billing.ByUse ? 'metered' : 'included');

export const modelText = ({ provider, model }: GoalRoutine): string => (provider ? `${model ?? 'default model'} on ${provider}, ${costOf(provider)}` : (model ?? "the agent's model"));

export const cadenceText = ({ trigger }: GoalRoutine): string => TRIGGERS[trigger.kind as TriggerKind]?.label(trigger as unknown as Trigger) ?? String(trigger.kind);

const briefFor = (change: GoalChange, head: string): DecisionBrief => {
  const also = [
    change.routine ? `Routine "${change.routine.name}" switches on: ${cadenceText(change.routine)}, ${modelText(change.routine)}.` : '',
    change.apps?.length ? `You connect ${change.apps.map(appName).join(', ')} yourself.` : '',
    change.view ? `Adds the view "${change.view.id}".` : ''
  ].filter(Boolean);
  const review = change.op === GoalOp.Review ? `No one touched it for ${GOAL_REVIEW_DAYS} days. No leaves it as it is.` : 'Nothing changes if you say no.';

  return { asks: head.slice(0, 140), onYes: [ON_YES[change.op], ...also].join(' '), consequences: review, details: '' };
};

async function routineOf(root: string, change: GoalChange): Promise<{ routine: Routine } | { problem: string } | null> {
  const draft = change.routine;
  if (!draft) {
    return null;
  }
  const made = compose(draft, { taken: (await loadRoutines(root)).map((one) => one.id), agents: [draft.agent] });

  return 'problem' in made ? made : { routine: { ...made.routine, enabled: true, ...(draft.provider && { provider: draft.provider }), ...(draft.model && { model: draft.model }) } };
}

async function problemOf(root: string, change: GoalChange): Promise<string | null> {
  const made = await routineOf(root, change);
  if (made && 'problem' in made) {
    return made.problem;
  }
  if (!change.view) {
    return null;
  }
  if (!/^[A-Za-z0-9][\w-]*$/.test(change.view.id)) {
    return 'A view id is letters, digits, dashes and underscores.';
  }
  if (await dashboardStore(root).has(change.view.id)) {
    return `A view "${change.view.id}" already exists.`;
  }
  const parsed = parseDashboard(JSON.stringify(forNewPage(change.view.spec)));

  return parsed.ok ? null : parsed.problem;
}

export async function proposeGoal(root: string, change: GoalChange, { agent, line }: { agent: string; line?: string }, { now = Date.now }: Clock = {}): Promise<Proposed> {
  const goals = await loadGoals(root);
  const out = changeGoals(goals, change, { now: now(), newId: newGoalId });
  if (!out.ok) {
    return out;
  }
  const problem = await problemOf(root, change);
  if (problem) {
    return { ok: false, reason: problem };
  }

  const goal = goals.find((one) => one.id === change.id);
  const fingerprint = fingerprintOf(change, goal);
  const before = (await listProposals(root)).find((p) => p.signal.kind === GOAL_SIGNAL && p.signal.fingerprint === fingerprint);
  if (before?.state === ProposalState.Discarded) {
    return { ok: false, reason: 'The user said no to this. Do not propose it again.' };
  }
  if (before?.state === ProposalState.Ready) {
    return { ok: true, proposal: before };
  }

  const head = HEADS[change.op]((out.after ?? out.before)!.text);
  const proposal: Proposal = {
    id: randomUUID().slice(0, 8),
    agent,
    project: basename(root),
    route: HOME,
    line: line ?? head,
    variant: 'data',
    signal: { kind: GOAL_SIGNAL, fingerprint },
    state: ProposalState.Ready,
    at: new Date(now()).toISOString(),
    brief: briefFor(change, head),
    data: { finding: GOAL_SIGNAL, view: GOAL_VIEW, files: [], goal: change, was: goal?.text }
  };
  await saveProposal(root, proposal);

  return { ok: true, proposal };
}

export async function resolveGoal(root: string, proposal: Proposal, allows: (provider: string) => boolean, { now = Date.now }: Clock = {}): Promise<Resolved> {
  const change = proposal.data!.goal!;
  const provider = change.routine?.provider;
  if (provider && !allows(provider)) {
    return { ok: false, reason: `${provider} is billed by use and is off. Turn it on in agent settings, or ask for another model.` };
  }

  const made = await routineOf(root, change);
  if (made && 'problem' in made) {
    return { ok: false, reason: made.problem };
  }
  const out = changeGoals(await loadGoals(root), change, { now: now(), newId: newGoalId });
  if (!out.ok) {
    return out;
  }

  const goals = made && out.after ? out.goals.map((goal) => (goal === out.after ? { ...goal, routine: made.routine.id } : goal)) : out.goals;
  const files = [
    { path: GOALS_FILE, content: serializeGoals(goals) },
    ...(change.view ? [{ path: `.feega/views/${change.view.id}.json`, content: `${JSON.stringify(forNewPage(change.view.spec), null, 2)}\n` }] : []),
    ...(made ? [{ path: `${ROUTINES_DIR}/${made.routine.id}.json`, content: serializeRoutine(made.routine) }] : [])
  ];

  return { ok: true, proposal: { ...proposal, data: { ...proposal.data!, files: files.map((file) => ({ ...file, base: undefined })) } } };
}

export async function askStale(root: string, clock: Clock = {}): Promise<void> {
  const now = clock.now ?? Date.now;
  for (const goal of await loadGoals(root)) {
    if (isStale(goal, now())) {
      await proposeGoal(root, { op: GoalOp.Review, id: goal.id }, { agent: ASKER }, clock);
    }
  }
}
