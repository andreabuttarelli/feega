import { nextRun, parseCron } from './cron';
import { DEFAULT_LIMITS, TRIGGERS, TriggerKind, parseRoutine, routineProblem, type Limits, type Routine } from './routine';

const HOME = '/';
const ID_CHARS = 64;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIME_DIGITS = 2;

type Raw = Record<string, unknown>;

export type Draft = { id?: string; name: string; agent: string; prompt: string; trigger: Raw; scope?: string[]; limits?: Partial<Limits> };

export type Changes = Partial<Omit<Draft, 'id'>>;

export type Composed = { routine: Routine } | { problem: string };

export type Context = { taken: string[]; agents: string[] };

export const idFrom = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ID_CHARS);

const triggerProblem = (trigger: Raw): string | null => {
  const row = TRIGGERS[trigger.kind as TriggerKind];
  if (!row) {
    return `The trigger kind "${String(trigger.kind)}" is unknown. Use one of ${Object.values(TriggerKind).join(', ')}.`;
  }

  return row.parse(trigger) ? null : `A ${String(trigger.kind)} trigger needs ${row.needs}.`;
};

const agentProblem = (agent: string, agents: string[]): string | null => (agents.includes(agent) ? null : `The agent "${agent}" is not in this team. Use one of ${agents.join(', ')}.`);

function validated(id: string, enabled: boolean, draft: Changes & Required<Pick<Draft, 'name' | 'agent' | 'prompt' | 'trigger'>>, agents: string[]): Composed {
  const problem = triggerProblem(draft.trigger) ?? agentProblem(draft.agent, agents);
  if (problem) {
    return { problem };
  }
  const text = JSON.stringify({ name: draft.name, enabled, trigger: draft.trigger, agent: draft.agent, prompt: draft.prompt, scope: draft.scope ?? [HOME], limits: { ...DEFAULT_LIMITS, ...draft.limits } });
  const unreadable = routineProblem(id, text);

  return unreadable ? { problem: unreadable } : { routine: parseRoutine(id, text) as Routine };
}

export function compose(draft: Draft, { taken, agents }: Context): Composed {
  const id = draft.id ?? idFrom(draft.name);
  if (taken.includes(id)) {
    return { problem: `A routine "${id}" already exists. Change it with update, or give this one another name.` };
  }

  return validated(id, false, draft, agents);
}

export function amend(routine: Routine, changes: Changes, agents: string[]): Composed {
  const { id, enabled, name, agent, prompt, trigger, scope, limits } = routine;

  return validated(id, enabled, { name, agent, prompt, scope, limits, trigger: trigger as unknown as Raw, ...definedOnly(changes) }, agents);
}

const definedOnly = (changes: Changes): Changes => Object.fromEntries(Object.entries(changes).filter(([key, value]) => value !== undefined && ['name', 'agent', 'prompt', 'trigger', 'scope', 'limits'].includes(key)));

const pad = (value: number): string => String(value).padStart(TIME_DIGITS, '0');

const whenOf = (ms: number): string => {
  const at = new Date(ms);

  return `${WEEKDAYS[at.getDay()]} ${at.getDate()} ${MONTHS[at.getMonth()]} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

export function nextText(routine: Routine, now: number): string | null {
  const spec = routine.trigger.kind === TriggerKind.Cron ? parseCron(routine.trigger.schedule) : null;
  const at = spec ? nextRun(spec, now) : null;

  return at === null ? null : whenOf(at);
}

export function describeRoutine(routine: Routine, now: number): string {
  const label = TRIGGERS[routine.trigger.kind].label(routine.trigger);
  const state = routine.enabled ? 'On.' : 'Off.';
  const next = nextText(routine, now);
  const rest = next === null ? 'It runs when the event arrives, after you say yes.' : `${routine.enabled ? 'Next' : 'When on, next'} run ${next}. It asks you first.`;

  return `${routine.name}: ${label}, agent ${routine.agent}. ${state} ${rest}`;
}
