import { SignalKind, type Signal } from '../signals/signal';
import { parseCron } from './cron';

export enum TriggerKind {
  Cron = 'cron',
  Signal = 'signal',
  Webhook = 'webhook',
  Github = 'github',
  App = 'app',
  Manual = 'manual'
}

export enum Stance {
  Ask = 'ask',
  Direct = 'direct'
}

export type Trigger =
  | { kind: TriggerKind.Cron; schedule: string }
  | { kind: TriggerKind.Signal; signal: SignalKind }
  | { kind: TriggerKind.Webhook }
  | { kind: TriggerKind.Github; event: string }
  | { kind: TriggerKind.App; app: string; event: string; config: Record<string, unknown>; filter: Record<string, unknown> }
  | { kind: TriggerKind.Manual };

export type RoutineEvent =
  | { kind: TriggerKind.Cron; routineId: string; at: number }
  | { kind: TriggerKind.Signal; signal: Signal; at: number }
  | { kind: TriggerKind.Webhook; routineId: string; payload: unknown; at: number }
  | { kind: TriggerKind.Github; routineId: string; event: string; action?: string; payload: unknown; at: number }
  | { kind: TriggerKind.App; routineId: string; app: string; event: string; payloads: unknown[]; count: number; at: number }
  | { kind: TriggerKind.Manual; routineId: string; at: number };

export type Limits = { runsPerDay: number; tokensPerDay: number };

export type Routine = { id: string; name: string; enabled: boolean; trigger: Trigger; agent: string; prompt: string; scope: string[]; limits: Limits; provider?: string; model?: string };

export const DEFAULT_LIMITS: Limits = { runsPerDay: 3, tokensPerDay: 400_000 };

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const HOME = '/';
const SIGNAL_KINDS = new Set<string>(Object.values(SignalKind));

type Raw = Record<string, unknown>;

const isObject = (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value);

type Row = {
  fed: boolean;
  alone: boolean;
  stance: Stance;
  label: (trigger: Trigger) => string;
  needs: string;
  parse: (raw: Raw) => Trigger | null;
  fires: (trigger: Trigger, routineId: string, event: RoutineEvent) => boolean;
};

const forRoutine = (_trigger: Trigger, routineId: string, event: RoutineEvent): boolean => 'routineId' in event && event.routineId === routineId;

export const TRIGGERS: Record<TriggerKind, Row> = {
  [TriggerKind.Cron]: {
    needs: 'a five field schedule in local time, such as 0 9 * * 1 for Monday at 9',
    stance: Stance.Ask,
    alone: true,
    fed: false,
    label: (trigger) => `Schedule ${(trigger as Extract<Trigger, { kind: TriggerKind.Cron }>).schedule}`,
    parse: (raw) => (typeof raw.schedule === 'string' && parseCron(raw.schedule) ? { kind: TriggerKind.Cron, schedule: raw.schedule } : null),
    fires: forRoutine
  },
  [TriggerKind.Signal]: {
    needs: `one signal of ${[...SIGNAL_KINDS].join(', ')}`,
    stance: Stance.Ask,
    alone: true,
    fed: false,
    label: (trigger) => `Signal ${(trigger as Extract<Trigger, { kind: TriggerKind.Signal }>).signal}`,
    parse: (raw) => (typeof raw.signal === 'string' && SIGNAL_KINDS.has(raw.signal) ? { kind: TriggerKind.Signal, signal: raw.signal as SignalKind } : null),
    fires: (trigger, _id, event) => trigger.kind === TriggerKind.Signal && event.kind === TriggerKind.Signal && event.signal.kind === trigger.signal
  },
  [TriggerKind.Webhook]: {
    needs: 'nothing more',
    stance: Stance.Ask,
    alone: true,
    fed: true,
    label: () => 'Webhook',
    parse: () => ({ kind: TriggerKind.Webhook }),
    fires: forRoutine
  },
  [TriggerKind.Github]: {
    needs: 'the event name, such as issues or issues.opened',
    stance: Stance.Ask,
    alone: true,
    fed: true,
    label: (trigger) => `GitHub ${(trigger as Extract<Trigger, { kind: TriggerKind.Github }>).event}`,
    parse: (raw) => (typeof raw.event === 'string' && raw.event !== '' ? { kind: TriggerKind.Github, event: raw.event } : null),
    fires: (trigger, id, event) => trigger.kind === TriggerKind.Github && event.kind === TriggerKind.Github && forRoutine(trigger, id, event) && [event.event, `${event.event}.${event.action}`].includes(trigger.event)
  },
  [TriggerKind.App]: {
    needs: 'app (the connected app, such as linear), event (the trigger slug the app offers, such as LINEAR_ISSUE_CREATED_TRIGGER), config (what the trigger needs, such as { "team_id": "..." }) and an optional filter ({ "data.labels": "design" } keeps only matching events, no model is used). In Feega Cloud the event ANY hands every event of the app to the agent',
    stance: Stance.Ask,
    alone: true,
    fed: true,
    label: (trigger) => {
      const { app, event } = trigger as Extract<Trigger, { kind: TriggerKind.App }>;

      return `App ${app} ${event}`;
    },
    parse: (raw) => {
      const config = raw.config ?? {};
      const filter = raw.filter ?? {};
      const valid = typeof raw.app === 'string' && /^[a-z0-9_]{1,64}$/.test(raw.app) && typeof raw.event === 'string' && /^[A-Z0-9_]{1,128}$/.test(raw.event) && isObject(config) && isObject(filter);

      return valid ? { kind: TriggerKind.App, app: raw.app as string, event: raw.event as string, config: config as Raw, filter: filter as Raw } : null;
    },
    fires: (trigger, id, event) => trigger.kind === TriggerKind.App && event.kind === TriggerKind.App && forRoutine(trigger, id, event)
  },
  [TriggerKind.Manual]: {
    needs: 'nothing more',
    stance: Stance.Direct,
    alone: false,
    fed: false,
    label: () => 'Manual',
    parse: () => ({ kind: TriggerKind.Manual }),
    fires: forRoutine
  }
};

export const firing = (routines: Routine[], event: RoutineEvent): Routine[] =>
  routines.filter((routine) => routine.trigger.kind === event.kind && (routine.enabled || event.kind === TriggerKind.Manual) && TRIGGERS[event.kind].fires(routine.trigger, routine.id, event));

const count = (value: unknown, fallback: number): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : fallback);

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

type Checked = { routine: Routine } | { problem: string };

function check(id: string, text: string): Checked {
  let raw: Raw | null;
  try {
    raw = JSON.parse(text) as Raw | null;
  } catch {
    return { problem: 'The file is not valid JSON.' };
  }
  if (!raw || typeof raw !== 'object') {
    return { problem: 'The file is not a JSON object.' };
  }
  const trigger = raw.trigger as Raw | undefined;
  const parsed = trigger && TRIGGERS[trigger.kind as TriggerKind]?.parse(trigger);
  const scope = raw.scope === undefined ? [HOME] : raw.scope;
  const limits = (raw.limits ?? {}) as Raw;
  const scoped = Array.isArray(scope) && scope.length > 0 && scope.every((route) => typeof route === 'string' && route.startsWith(HOME));
  const problem =
    (raw.id !== undefined && raw.id !== id ? `The id "${String(raw.id)}" does not match the file name ${id}.` : null) ??
    (!ID.test(id) ? `The file name ${id} is not a valid id: use lowercase letters, digits, - and _.` : null) ??
    (!parsed ? 'The trigger is missing, unknown or unreadable (a cron needs a five field schedule).' : null) ??
    (!isText(raw.name) ? 'The name is missing.' : null) ??
    (!isText(raw.agent) ? 'The agent is missing.' : null) ??
    (typeof raw.prompt !== 'string' ? 'The prompt is missing.' : null) ??
    (!scoped ? 'The scope must be a list of routes that start with /.' : null);
  if (problem !== null || !parsed) {
    return { problem: problem ?? 'The routine cannot be read.' };
  }

  return {
    routine: {
      id,
      name: raw.name as string,
      enabled: raw.enabled === true,
      trigger: parsed,
      agent: raw.agent as string,
      prompt: raw.prompt as string,
      scope: scope as string[],
      ...(isText(raw.provider) && { provider: raw.provider }),
      ...(isText(raw.model) && { model: raw.model }),
      limits: { runsPerDay: count(limits.runsPerDay, DEFAULT_LIMITS.runsPerDay), tokensPerDay: count(limits.tokensPerDay, DEFAULT_LIMITS.tokensPerDay) }
    }
  };
}

export const parseRoutine = (id: string, text: string): Routine | null => {
  const checked = check(id, text);

  return 'routine' in checked ? checked.routine : null;
};

export const routineProblem = (id: string, text: string): string | null => {
  const checked = check(id, text);

  return 'problem' in checked ? checked.problem : null;
};

export const serializeRoutine = (routine: Routine): string => `${JSON.stringify(routine, null, 2)}\n`;
