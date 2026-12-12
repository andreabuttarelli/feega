import { STAGES, Stage } from './stages';
import { EventKind, type Contact, type CrmEvent } from './types';

export type FunnelStep = { stage: Stage; count: number; reached: number | null; conversion: number | null };
export type Funnel = { steps: FunnelStep[]; replyRate: number | null; callsThisWeek: number };

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
const MONDAY_OFFSET = 6;
const PERCENT = 100;

const percent = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * PERCENT));

function weekOf(now: Date) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setTime(start.getTime() - ((start.getUTCDay() + MONDAY_OFFSET) % WEEK_DAYS) * DAY_MS);
  const end = new Date(start.getTime() + WEEK_DAYS * DAY_MS);

  return { start: start.toISOString(), end: end.toISOString(), startDay: start.toISOString().slice(0, 10), endDay: end.toISOString().slice(0, 10) };
}

const contactsWith = (events: readonly CrmEvent[], kind: EventKind) => new Set(events.filter((event) => event.kind === kind).map((event) => event.contactId));

function callsThisWeek(contacts: readonly Contact[], events: readonly CrmEvent[], now: Date) {
  const week = weekOf(now);
  const logged = events.filter((event) => event.kind === EventKind.Call && event.at >= week.start && event.at < week.end).length;
  const booked = contacts.filter((contact) => contact.stage === Stage.CallBooked && contact.nextActionAt !== null && contact.nextActionAt >= week.startDay && contact.nextActionAt < week.endDay).length;

  return logged + booked;
}

export function funnelOf(contacts: readonly Contact[], events: readonly CrmEvent[], now: Date): Funnel {
  const funnelStages = STAGES.filter((entry) => entry.inFunnel).map((entry) => entry.id);
  const active = contacts.filter((contact) => contact.stage !== Stage.Lost);
  const reachedBy = (index: number) => active.filter((contact) => funnelStages.indexOf(contact.stage) >= index).length;

  const steps = STAGES.map((entry): FunnelStep => {
    const count = contacts.filter((contact) => contact.stage === entry.id).length;
    const index = funnelStages.indexOf(entry.id);
    if (index < 0) {
      return { stage: entry.id, count, reached: null, conversion: null };
    }

    const reached = reachedBy(index);

    return { stage: entry.id, count, reached, conversion: index === 0 ? null : percent(reached, reachedBy(index - 1)) };
  });

  const emailed = contactsWith(events, EventKind.EmailSent);
  const replied = [...contactsWith(events, EventKind.Reply)].filter((id) => emailed.has(id));

  return { steps, replyRate: percent(replied.length, emailed.size), callsThisWeek: callsThisWeek(contacts, events, now) };
}
