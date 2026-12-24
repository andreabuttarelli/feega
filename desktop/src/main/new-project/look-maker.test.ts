import { describe, expect, it } from 'vitest';
import { FailReason, LookKind, RequestKind, type Look, type MakerEvent } from '../../../../packages/home-ui/src/new-project/model';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { AgentFailure, type AgentTurn } from './agent-turn';
import { lookMaker } from './look-maker';

const request = { text: 'a site for my night train company, Nocturne', kind: RequestKind.Site };

const reply = (change: object = {}) =>
  JSON.stringify({
    name: 'Paper',
    mood: 'warm paper, one serif',
    brand: 'Nocturne',
    palette: { page: '#f6f1e7', surface: '#fffaf0', ink: '#1b1712', muted: '#6b6256', accent: '#b4441f', onAccent: '#ffffff', line: '#ded5c4', spot: '#b4441f' },
    display: 'Fraunces',
    body: 'DM Sans',
    displayWeight: 600,
    displayTracking: '-0.03em',
    displayCase: 'none',
    radius: 12,
    headline: 'Trains that sleep with you.',
    lede: 'Fourteen night routes across Europe.',
    button: 'Book a seat',
    section: 'Tonight',
    nav: ['Trains', 'Fares', 'Help'],
    items: [
      { title: 'Paris to Vienna', line: 'Departs 21:40' },
      { title: 'Berlin to Rome', line: 'Departs 19:55' },
      { title: 'Amsterdam to Zurich', line: 'Departs 22:10' }
    ],
    layout: 'poster',
    density: 'regular',
    scale: 'regular',
    ...change
  });

const OTHER_ACCENT = '#2255cc';
const NEVER = new AbortController().signal;
const CLEAN = 0;
const FIRST_FREE = 1;
const SECOND_FREE = 2;
const FALLBACK_NAME = 'Clean';

const other = () => reply({ name: 'Night', palette: { page: '#0c0d12', surface: '#16181f', ink: '#f1efe9', muted: '#9a9da8', accent: OTHER_ACCENT, onAccent: '#ffffff', line: '#2a2d37', spot: OTHER_ACCENT }, layout: 'glow' });

const collect = async (turn: AgentTurn, slots = [CLEAN, FIRST_FREE, SECOND_FREE], signal = NEVER) => {
  const events: MakerEvent[] = [];
  await lookMaker({ turn, clean: (asked) => looksFor(asked.text, 0)[0] }).make(request, 0, slots, (event) => events.push(event), signal);

  return events;
};

const readyOf = (events: MakerEvent[], slot: number): Look | undefined => events.flatMap((event) => (event.kind === 'ready' && event.slot === slot ? [event.look] : []))[0];

const failedOf = (events: MakerEvent[], slot: number) => events.flatMap((event) => (event.kind === 'failed' && event.slot === slot ? [event.reason] : []))[0];

describe('lookMaker', () => {
  it('asks the three agents at the same time', async () => {
    const started: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const turn: AgentTurn = async (prompt) => {
      started.push(prompt);
      await gate;

      return started.length === 1 ? reply() : other();
    };
    const running = collect(turn);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(started).toHaveLength(3);
    release();
    await running;
  });

  it('gives slot zero the fixed clean brief and the free slots their own', async () => {
    const prompts: string[] = [];
    await collect(async (prompt) => (prompts.push(prompt), other()));

    expect(prompts.filter((prompt) => prompt.includes('Brief: Clean'))).toHaveLength(1);
    expect(new Set(prompts).size).toBe(prompts.length);
  });

  it('shows the looks that came back, tagged by slot', async () => {
    let call = 0;
    const events = await collect(async () => (call++ === 0 ? reply({ name: 'First' }) : call === 2 ? other() : reply({ name: 'Third', radius: 0, layout: 'board', palette: { page: '#ffffff', surface: '#ffffff', ink: '#111111', muted: '#666666', accent: '#118833', onAccent: '#ffffff', line: '#dddddd', spot: '#118833' } })));

    expect(readyOf(events, CLEAN)?.kind).toBe(LookKind.Clean);
    expect(readyOf(events, FIRST_FREE)?.kind).toBe(LookKind.Free);
    expect(readyOf(events, SECOND_FREE)?.kind).toBe(LookKind.Free);
  });

  it('falls back to the hand made clean look when slot zero times out', async () => {
    const events = await collect(async (prompt) => {
      if (prompt.includes('Brief: Clean')) {
        throw new AgentFailure(FailReason.Timeout);
      }

      return prompt.includes('Direction one') ? other() : reply();
    });

    expect(readyOf(events, CLEAN)?.name).toBe(FALLBACK_NAME);
    expect(failedOf(events, CLEAN)).toBeUndefined();
  });

  it('falls back when slot zero answers with something unreadable', async () => {
    const events = await collect(async (prompt) => (prompt.includes('Brief: Clean') ? 'I cannot do that' : prompt.includes('Direction one') ? other() : reply()));

    expect(readyOf(events, CLEAN)?.name).toBe(FALLBACK_NAME);
  });

  it('fails only the free slot that failed', async () => {
    const events = await collect(async (prompt) => {
      if (prompt.includes('Direction one')) {
        throw new AgentFailure(FailReason.AgentGone);
      }

      return prompt.includes('Brief: Clean') ? reply({ layout: 'clean' }) : other();
    });

    expect(failedOf(events, FIRST_FREE)).toBe(FailReason.AgentGone);
    expect(readyOf(events, SECOND_FREE)).toBeDefined();
    expect(readyOf(events, CLEAN)).toBeDefined();
  });

  it('refuses a free look that repeats another one', async () => {
    const events = await collect(async () => other(), [FIRST_FREE, SECOND_FREE]);
    const ready = [readyOf(events, FIRST_FREE), readyOf(events, SECOND_FREE)].filter(Boolean);

    expect(ready).toHaveLength(1);
    expect([failedOf(events, FIRST_FREE), failedOf(events, SECOND_FREE)].filter(Boolean)).toEqual([FailReason.Unreadable]);
  });

  it('never lets a value out of the allowed fonts through', async () => {
    const events = await collect(async (prompt) => (prompt.includes('Direction one') ? reply({ display: 'Papyrus' }) : other()));

    expect(failedOf(events, FIRST_FREE)).toBe(FailReason.Unreadable);
  });

  it('ends the sessions when the person cancels', async () => {
    const control = new AbortController();
    const seen: boolean[] = [];
    const turn: AgentTurn = (_prompt, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => (seen.push(signal.aborted), reject(new AgentFailure(FailReason.Cancelled))));
      });
    const running = collect(turn, [CLEAN, FIRST_FREE, SECOND_FREE], control.signal);
    await new Promise((resolve) => setTimeout(resolve, 10));
    control.abort();
    const events = await running;

    expect(seen).toEqual([true, true, true]);
    expect(failedOf(events, FIRST_FREE)).toBe(FailReason.Cancelled);
    expect(readyOf(events, CLEAN)).toBeUndefined();
  });

  it('changes one look with the words the person gave', async () => {
    const prompts: string[] = [];
    const events: MakerEvent[] = [];
    const start = looksFor(request.text, 0)[0];
    await lookMaker({ turn: async (prompt) => (prompts.push(prompt), reply({ layout: 'clean' })), clean: (asked) => looksFor(asked.text, 0)[0] }).change(start, 'rounder and warmer', CLEAN, (event) => events.push(event), NEVER);

    expect(prompts[0]).toContain('rounder and warmer');
    expect(readyOf(events, CLEAN)?.kind).toBe(LookKind.Clean);
  });

  it('asks again once when the answer cannot be used, and shows the second one', async () => {
    let call = 0;
    const events = await collect(async () => (call++ === 0 ? 'not json at all' : other()), [FIRST_FREE]);

    expect(readyOf(events, FIRST_FREE)?.kind).toBe(LookKind.Free);
    expect(failedOf(events, FIRST_FREE)).toBeUndefined();
  });

  it('gives up after the second unusable answer', async () => {
    let calls = 0;
    const events = await collect(async () => (calls++, 'not json at all'), [FIRST_FREE]);

    expect(calls).toBe(2);
    expect(failedOf(events, FIRST_FREE)).toBe(FailReason.Unreadable);
  });

  it('turns down a purple look nobody asked for, and takes it when asked', async () => {
    const violet = () => reply({ name: 'Dusk', palette: { page: '#1a1030', surface: '#241845', ink: '#f1efe9', muted: '#a79cc4', accent: '#9b5cff', onAccent: '#ffffff', line: '#3a2a66', spot: '#9b5cff' }, layout: 'glow' });
    let calls = 0;
    const unasked = await collect(async () => (calls++, violet()), [FIRST_FREE]);

    expect(calls).toBe(2);
    expect(failedOf(unasked, FIRST_FREE)).toBe(FailReason.Unreadable);

    const events: MakerEvent[] = [];
    await lookMaker({ turn: async () => violet(), clean: (asked) => looksFor(asked.text, 0)[0] }).make({ text: 'a purple site for my yoga studio', kind: RequestKind.Site }, 0, [FIRST_FREE], (event) => events.push(event), NEVER);

    expect(readyOf(events, FIRST_FREE)?.kind).toBe(LookKind.Free);
  });
});
