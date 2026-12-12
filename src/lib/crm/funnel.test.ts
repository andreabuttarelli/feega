import { describe, expect, it } from 'vitest';
import { Stage } from './stages';
import { EventKind } from './types';
import { funnelOf } from './funnel';
import { contact, event } from './fixtures';

const NOW = new Date('2026-12-10T12:00:00Z');

describe('funnelOf', () => {
  const contacts = [
    contact({ id: '1', stage: Stage.Lead }),
    contact({ id: '2', stage: Stage.Contacted }),
    contact({ id: '3', stage: Stage.Replied }),
    contact({ id: '4', stage: Stage.CallDone }),
    contact({ id: '5', stage: Stage.Paying }),
    contact({ id: '6', stage: Stage.Lost })
  ];

  it('counts the contacts at each stage', () => {
    const { steps } = funnelOf(contacts, [], NOW);

    expect(steps.map((step) => [step.stage, step.count])).toEqual([
      ['lead', 1],
      ['contacted', 1],
      ['replied', 1],
      ['call_booked', 0],
      ['call_done', 1],
      ['trial', 0],
      ['paying', 1],
      ['lost', 1]
    ]);
  });

  it('counts a contact as having reached every stage up to its own', () => {
    const { steps } = funnelOf(contacts, [], NOW);

    expect(steps.filter((step) => step.reached !== null).map((step) => [step.stage, step.reached])).toEqual([
      ['lead', 5],
      ['contacted', 4],
      ['replied', 3],
      ['call_booked', 2],
      ['call_done', 2],
      ['trial', 1],
      ['paying', 1]
    ]);
  });

  it('gives the conversion from the previous stage as a percentage, null when nothing came before', () => {
    const { steps } = funnelOf(contacts, [], NOW);
    const by = Object.fromEntries(steps.map((step) => [step.stage, step.conversion]));

    expect(by.lead).toBeNull();
    expect(by.contacted).toBe(80);
    expect(by.replied).toBe(75);
    expect(by.trial).toBe(50);
    expect(funnelOf([], [], NOW).steps[1].conversion).toBeNull();
  });

  it('divides contacts that replied by contacts that were emailed', () => {
    const events = [
      event({ contactId: '1', kind: EventKind.EmailSent }),
      event({ contactId: '1', kind: EventKind.EmailSent }),
      event({ contactId: '2', kind: EventKind.EmailSent }),
      event({ contactId: '3', kind: EventKind.EmailSent }),
      event({ contactId: '4', kind: EventKind.EmailSent }),
      event({ contactId: '3', kind: EventKind.Reply })
    ];

    expect(funnelOf(contacts, events, NOW).replyRate).toBe(25);
    expect(funnelOf(contacts, [], NOW).replyRate).toBeNull();
  });

  it('counts calls logged this week plus calls booked for this week', () => {
    const events = [
      event({ kind: EventKind.Call, at: '2026-12-07T09:00:00Z' }),
      event({ kind: EventKind.Call, at: '2026-12-02T09:00:00Z' }),
      event({ kind: EventKind.Note, at: '2026-12-08T09:00:00Z' })
    ];
    const booked = [contact({ id: 'b', stage: Stage.CallBooked, nextActionAt: '2026-12-11' }), contact({ id: 'c', stage: Stage.CallBooked, nextActionAt: '2026-12-21' })];

    expect(funnelOf(booked, events, NOW).callsThisWeek).toBe(2);
  });
});
