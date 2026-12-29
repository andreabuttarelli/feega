import { parseCron } from './cron';
import { DEFAULT_LIMITS, TRIGGERS, TriggerKind, parseRoutine, routineProblem, type Limits, type Routine } from './routine';
import { nextIn, wallOf } from './zone';

const HOME = '/';
const ID_CHARS = 64;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIME_DIGITS = 2;

type Raw = Record<string, unknown>;

export type Draft = { id?: string; name: string; agent: string; prompt: string; trigger: Raw; scope?: string[]; limits?: Partial<Limits> };

export type Changes = Partial<Omit<Draft, 'id'>>;

export type Composed = { routine: Routine } | { problem: string };

export type AppCatalog = { app: string; events: { slug: string; required: string[] }[] }[];

export type Context = { taken: string[]; agents: string[]; apps?: AppCatalog | null };

const SHOWN_EVENTS = 12;

const SKIP = 'skip' as const;

const OFF_APPS = 'Events of connected apps are not switched on for this account.';

function appProblem(trigger: Raw, apps: AppCatalog | null | undefined): string | null {
  if (trigger.kind !== TriggerKind.App) {
    return null;
  }
  if (!apps) {
    return OFF_APPS;
  }
  const app = apps.find((one) => one.app === trigger.app);
  if (!app) {
    return `${String(trigger.app)} is not connected to this team. Connect it from Connectors in the Feega editor, then ask again. Connected: ${apps.map((one) => one.app).join(', ') || 'none'}.`;
  }
  const event = app.events.find((one) => one.slug === trigger.event);
  if (!event) {
    return `${app.app} has no event "${String(trigger.event)}". It offers: ${app.events.slice(0, SHOWN_EVENTS).map((one) => one.slug).join(', ')}.`;
  }
  const config = (trigger.config ?? {}) as Raw;
  const missing = event.required.filter((key) => config[key] === undefined);

  return missing.length ? `${event.slug} needs ${missing.join(', ')} in config. Ask the person for it.` : null;
}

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

function validated(id: string, enabled: boolean, draft: Changes & Required<Pick<Draft, 'name' | 'agent' | 'prompt' | 'trigger'>>, agents: string[], apps?: AppCatalog | null | typeof SKIP): Composed {
  const problem = triggerProblem(draft.trigger) ?? (apps === SKIP ? null : appProblem(draft.trigger, apps)) ?? agentProblem(draft.agent, agents);
  if (problem) {
    return { problem };
  }
  const text = JSON.stringify({ name: draft.name, enabled, trigger: draft.trigger, agent: draft.agent, prompt: draft.prompt, scope: draft.scope ?? [HOME], limits: { ...DEFAULT_LIMITS, ...draft.limits } });
  const unreadable = routineProblem(id, text);

  return unreadable ? { problem: unreadable } : { routine: parseRoutine(id, text) as Routine };
}

export function compose(draft: Draft, { taken, agents, apps }: Context): Composed {
  const id = draft.id ?? idFrom(draft.name);
  if (taken.includes(id)) {
    return { problem: `A routine "${id}" already exists. Change it with update, or give this one another name.` };
  }

  return validated(id, false, draft, agents, apps);
}

export function amend(routine: Routine, changes: Changes, agents: string[], apps?: AppCatalog | null): Composed {
  const { id, enabled, name, agent, prompt, trigger, scope, limits, provider, model } = routine;

  const made = validated(id, enabled, { name, agent, prompt, scope, limits, trigger: trigger as unknown as Raw, ...definedOnly(changes) }, agents, changes.trigger === undefined ? SKIP : apps);

  return 'problem' in made ? made : { routine: { ...made.routine, ...(provider && { provider }), ...(model && { model }) } };
}

const definedOnly = (changes: Changes): Changes => Object.fromEntries(Object.entries(changes).filter(([key, value]) => value !== undefined && ['name', 'agent', 'prompt', 'trigger', 'scope', 'limits'].includes(key)));

const pad = (value: number): string => String(value).padStart(TIME_DIGITS, '0');

const whenOf = (ms: number): string => {
  const at = new Date(ms);

  return `${WEEKDAYS[at.getDay()]} ${at.getDate()} ${MONTHS[at.getMonth()]} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

export function nextText(routine: Routine, now: number, zone: string | null = null): string | null {
  const spec = routine.trigger.kind === TriggerKind.Cron ? parseCron(routine.trigger.schedule) : null;
  const at = spec ? nextIn(spec, now, zone) : null;

  return at === null ? null : whenOf(zone ? wallOf(at, zone) : at);
}

export function describeRoutine(routine: Routine, now: number, zone: string | null = null): string {
  const label = TRIGGERS[routine.trigger.kind].label(routine.trigger);
  const state = routine.enabled ? 'On.' : 'Off.';
  const next = nextText(routine, now, zone);
  const rest = next === null ? 'It runs when the event arrives, after you say yes.' : `${routine.enabled ? 'Next' : 'When on, next'} run ${next}. It asks you first.`;

  return `${routine.name}: ${label}, agent ${routine.agent}. ${state} ${rest}`;
}
