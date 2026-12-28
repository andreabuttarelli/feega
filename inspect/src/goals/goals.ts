export enum Term {
  Short = 'short',
  Long = 'long'
}

export enum GoalOp {
  Add = 'add',
  Change = 'change',
  Close = 'close',
  Review = 'review'
}

export type GoalRoutine = { name: string; agent: string; prompt: string; trigger: Record<string, unknown>; provider?: string; model?: string };

export type GoalView = { id: string; spec: unknown };

export type Goal = { id: string; text: string; term: Term; at: number; reviewedAt: number; apps: string[]; view?: string; routine?: string };

export type GoalChange = { op: GoalOp; id?: string; text?: string; term?: Term; apps?: string[]; view?: GoalView; routine?: GoalRoutine };

export const GOAL_MAX_CHARS = 200;
export const GOALS_MAX = 12;
export const GOAL_REVIEW_DAYS = 60;

const DAY_MS = 86_400_000;

export const TERM_LABELS: Record<Term, string> = { [Term.Short]: 'Short term', [Term.Long]: 'Long term' };

const RULES = [
  'Work you start on your own names in its line the goal it serves. Do not start work that serves none, unless it is a serious bug or a security risk.',
  'What the user asks in chat, do without objection.',
  'Never edit .feega/goals.json. Propose adding, changing or closing a goal with feega_proposal_create and goal.',
  'For a goal marked "nothing set up", consider once which connected apps, view, routine and cheapest capable model it needs, and propose them on that goal.'
].join(' ');

export const cleanGoalText = (raw: unknown): string | null => {
  const collapsed = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';

  return collapsed ? collapsed.slice(0, GOAL_MAX_CHARS) : null;
};

export const isTerm = (value: unknown): value is Term => Object.values(Term).includes(value as Term);

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

export const isGoal = (value: unknown): value is Goal => {
  const row = value as Partial<Goal> | null;

  return typeof row === 'object' && row !== null && isText(row.id) && cleanGoalText(row.text) !== null && isTerm(row.term) && Number.isFinite(row.at) && Number.isFinite(row.reviewedAt) && Array.isArray(row.apps);
};

export const isStale = (goal: Goal, now: number): boolean => now - goal.reviewedAt >= GOAL_REVIEW_DAYS * DAY_MS;

const lineOf = (goal: Goal): string => {
  const setUp = [goal.apps.length ? `apps ${goal.apps.join(', ')}` : '', goal.view ? `view ${goal.view}` : '', goal.routine ? `routine ${goal.routine}` : ''].filter(Boolean).join('; ');

  return `- [${goal.id}] ${goal.text} (${setUp || 'nothing set up'})`;
};

export function goalsPrompt(goals: Goal[]): string | null {
  if (goals.length === 0) {
    return null;
  }

  const sections = Object.values(Term).flatMap((term) => {
    const rows = goals.filter((goal) => goal.term === term);

    return rows.length ? [`${TERM_LABELS[term]}:`, ...rows.map(lineOf)] : [];
  });

  return ["The user's project goals:", ...sections, RULES].join('\n');
}

export type Changed = { ok: true; goals: Goal[]; before: Goal | null; after: Goal | null } | { ok: false; reason: string };

const refused = (reason: string): Changed => ({ ok: false, reason });

export function changeGoals(goals: Goal[], change: GoalChange, { now, newId }: { now: number; newId: () => string }): Changed {
  const text = cleanGoalText(change.text);
  const extras = { ...(change.apps && { apps: change.apps }), ...(change.view && { view: change.view.id }) };

  if (change.op === GoalOp.Add) {
    if (!text) {
      return refused('A goal needs some text.');
    }
    if (goals.length >= GOALS_MAX) {
      return refused(`A project keeps at most ${GOALS_MAX} goals. Close one first.`);
    }
    const added: Goal = { id: newId(), text, term: change.term ?? Term.Short, at: now, reviewedAt: now, apps: [], ...extras };

    return { ok: true, goals: [...goals, added], before: null, after: added };
  }

  const before = goals.find((goal) => goal.id === change.id);
  if (!before) {
    return refused('That goal is no longer in the list.');
  }
  if (change.op === GoalOp.Close) {
    return { ok: true, goals: goals.filter((goal) => goal !== before), before, after: null };
  }

  const after: Goal = { ...before, ...(text && { text }), ...(change.term && { term: change.term }), ...extras, reviewedAt: now };

  return { ok: true, goals: goals.map((goal) => (goal === before ? after : goal)), before, after };
}
