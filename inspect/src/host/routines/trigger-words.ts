import { parseCron } from './cron';
import { TriggerKind, type Trigger } from './routine';
import { SignalKind } from '../signals/signal';

export type EventNames = Record<string, string>;

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ALL_WEEKDAYS = WEEKDAY_NAMES.length;
const TIME_DIGITS = 2;
const MONDAY_TO_FRIDAY = [1, 2, 3, 4, 5].join();
const TRIGGER_SUFFIX = /[_ ]trigger$/i;

const SIGNAL_WORDS: Record<SignalKind, string> = {
  [SignalKind.BrokenFlow]: 'A flow breaks',
  [SignalKind.FailingChecks]: 'Checks fail',
  [SignalKind.IdleSession]: 'The session goes idle',
  [SignalKind.NewCommits]: 'New commits land',
  [SignalKind.ScoreDrop]: 'A page score drops',
  [SignalKind.DesignDrift]: 'The design drifts',
  [SignalKind.Conformance]: 'A page breaks the design rules',
  [SignalKind.NewFlows]: 'A new flow appears',
  [SignalKind.AnalyticsCoverage]: 'Analytics tracking has gaps'
};

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const spaced = (text: string): string => text.replace(/[._]+/g, ' ').trim();

const titled = (text: string): string => spaced(text).split(' ').map(capital).join(' ');

const pad = (value: number): string => String(value).padStart(TIME_DIGITS, '0');

function scheduleWords(schedule: string): string {
  const spec = parseCron(schedule);
  const timed = spec !== null && spec.minutes.length === 1 && spec.hours.length === 1 && spec.anyDay && spec.months.length === 12;
  if (!timed) {
    return `On a schedule (${schedule})`;
  }

  const time = `${pad(spec.hours[0])}:${pad(spec.minutes[0])}`;
  if (spec.anyWeekday || spec.weekdays.length === ALL_WEEKDAYS) {
    return `Every day at ${time}`;
  }

  if ([...spec.weekdays].sort().join() === MONDAY_TO_FRIDAY) {
    return `Every weekday at ${time}`;
  }

  return `Every ${spec.weekdays.map((day) => WEEKDAY_NAMES[day]).join(', ')} at ${time}`;
}

const eventWords = (app: string, event: string, names: EventNames): string => {
  const known = names[event];
  if (known) {
    return capital(known.replace(TRIGGER_SUFFIX, '').trim());
  }

  const rest = event.replace(TRIGGER_SUFFIX, '').replace(new RegExp(`^${app}_`, 'i'), '');

  return capital(spaced(rest).toLowerCase());
};

type Words = (trigger: Trigger, names: EventNames) => string;

const WORDS: Record<TriggerKind, Words> = {
  [TriggerKind.Cron]: (trigger) => scheduleWords((trigger as Extract<Trigger, { kind: TriggerKind.Cron }>).schedule),
  [TriggerKind.Signal]: (trigger) => SIGNAL_WORDS[(trigger as Extract<Trigger, { kind: TriggerKind.Signal }>).signal],
  [TriggerKind.Webhook]: () => 'When its webhook is called',
  [TriggerKind.Github]: (trigger) => `${capital(spaced((trigger as Extract<Trigger, { kind: TriggerKind.Github }>).event))} on GitHub`,
  [TriggerKind.App]: (trigger, names) => {
    const { app, event } = trigger as Extract<Trigger, { kind: TriggerKind.App }>;

    return `${eventWords(app, event, names)} in ${titled(app)}`;
  },
  [TriggerKind.Manual]: () => 'Only when run by hand'
};

export const triggerWords = (trigger: Trigger, names: EventNames): string => WORDS[trigger.kind](trigger, names);

export function eventNamesOf(catalog: unknown): EventNames {
  const apps = (catalog as { apps?: { events?: { slug?: unknown; name?: unknown }[] }[] } | null)?.apps;
  if (!Array.isArray(apps)) {
    return {};
  }

  const pairs = apps.flatMap((one) => (Array.isArray(one.events) ? one.events : [])).filter((event) => typeof event.slug === 'string' && typeof event.name === 'string' && event.name !== '');

  return Object.fromEntries(pairs.map((event) => [event.slug as string, event.name as string]));
}
