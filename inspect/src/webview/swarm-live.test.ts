import { describe, expect, it } from 'vitest';
import { ActionKind, Role, type Doing, type LivePersona, type Move, type Observation, type Pilot, type Turn } from '../swarm/types';
import { Size } from './sizes';
import { RunPhase } from './swarm-run.svelte';
import { Screen, Severity } from './swarm-scenario';
import { Trait } from '../swarm/mood';
import { Buy } from '../swarm/verdict';
import { cardOf, rankFindings, swarmLive, type LivePort } from './swarm-live.svelte';

const ada: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 4 };
const bo: LivePersona = { ...ada, id: 'bo', name: 'Bo', start: '/pricing', screen: Screen.Phone };
const CARD = { x: 100, y: 200, width: 1000, height: 800 };
const observation: Observation = { url: '/', title: 'Home', text: 'hi', screenshot: null, elements: [{ ref: 'e0', text: 'Start free', role: Role.Link, rect: { x: 400, y: 100, w: 200, h: 40 }, href: '/signup' }] };

function fake(opts: { seen?: Observation } = {}) {
  const acted: [string, Doing][] = [];
  const followed: { x: number; y: number }[] = [];
  const restored: string[] = [];
  const done: string[] = [];
  const port: LivePort = {
    now: () => performance.now(),
    frames: (next) => {
      const timer = setInterval(() => next(performance.now()), 1);

      return () => clearInterval(timer);
    },
    sleep: async () => undefined,
    box: (route) => (route === '/' ? CARD : { x: 1400, y: 200, width: 400, height: 800 }),
    boxes: () => [CARD, { x: 1400, y: 200, width: 400, height: 800 }],
    prepare: async () => undefined,
    observe: async () => opts.seen ?? observation,
    act: async (card, move) => (acted.push([card.route, move]), { ok: true }),
    follow: (point) => void followed.push(point),
    restore: (card) => void restored.push(card.route),
    done: (result) => void done.push(result.persona)
  };

  return { port, acted, followed, restored, done };
}

const scripted = (...moves: Move[]): Pilot => {
  const used = new Map<string, number>();

  return { decide: async (turn: Turn) => moves[used.set(turn.persona.id, (used.get(turn.persona.id) ?? -1) + 1).get(turn.persona.id)!] };
};

const ALLOW = () => true;

describe('cardOf', () => {
  it('is the card of the start page at the size of the device', () => {
    expect(cardOf(ada)).toEqual({ route: '/', size: Size.Desktop });
    expect(cardOf({ ...bo, start: '/pricing?x=1' })).toEqual({ route: '/pricing', size: Size.Phone });
  });
});

describe('swarmLive', () => {
  it('acts on the card of the persona and ends with a summary', async () => {
    const world = fake();
    const run = swarmLive(world.port);

    await run.start([ada], scripted({ kind: ActionKind.Click, ref: 'e0' }, { kind: ActionKind.Done, success: true, summary: 'Signed up' }), ALLOW);

    expect(world.acted).toEqual([['/', { kind: ActionKind.Click, ref: 'e0' }]]);
    expect(run.phase).toBe(RunPhase.Done);
    expect(run.summary?.personas).toMatchObject([{ success: true, steps: 2, summary: 'Signed up' }]);
  });

  it('moves the cursor onto the element and asks the camera to follow it', async () => {
    const world = fake();
    const run = swarmLive(world.port);

    await run.start([ada], scripted({ kind: ActionKind.Click, ref: 'e0' }, { kind: ActionKind.Done, success: true, summary: 'ok' }), ALLOW);

    expect(world.followed).toEqual([{ x: CARD.x + 400 + 100, y: CARD.y + 100 + 20 }]);
  });

  it('does not act on an element that is not on the page, and says so', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const turns: Turn[] = [];
    const pilot: Pilot = { decide: async (turn) => (turns.push(turn), turn.step === 1 ? { kind: ActionKind.Click, ref: 'e99' } : { kind: ActionKind.Done, success: false, summary: 'x' }) };

    await run.start([ada], pilot, ALLOW);

    expect(world.acted).toEqual([]);
    expect(turns[1].last).toMatch(/no element e99/i);
  });

  it('places a note beside the card, never on it, and lists it in the summary', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const pilot: Pilot = { decide: async (_turn, say) => (await say('Label is unclear', Severity.Friction), { kind: ActionKind.Done, success: true, summary: 'ok' }) };

    await run.start([ada], pilot, ALLOW);

    const [note] = run.summary!.findings as typeof run.notes;
    const overlap = note.bubble.x < CARD.x + CARD.width && CARD.x < note.bubble.x + note.bubble.width && note.bubble.y < CARD.y + CARD.height && CARD.y < note.bubble.y + note.bubble.height;
    expect(note).toMatchObject({ note: 'Label is unclear', severity: Severity.Friction, frame: '/' });
    expect(overlap).toBe(false);
  });

  it('puts each persona on the card of its own device', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const pilot = scripted({ kind: ActionKind.Scroll, dy: 200 }, { kind: ActionKind.Done, success: true, summary: 'ok' });

    await run.start([ada, bo], pilot, ALLOW);

    expect(world.acted.map(([route]) => route).sort()).toEqual(['/', '/pricing']);
  });

  it('sends a go that is not allowed nowhere', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const pilot = scripted({ kind: ActionKind.Go, url: 'https://evil.example' }, { kind: ActionKind.Done, success: false, summary: 'x' });

    await run.start([ada], pilot, (url) => !url.includes('evil'));

    expect(world.acted).toEqual([]);
  });

  it('types one character at a time', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const pilot = scripted({ kind: ActionKind.Type, ref: 'e0', text: 'abc' }, { kind: ActionKind.Done, success: true, summary: 'ok' });

    await run.start([ada], pilot, ALLOW);

    expect(world.acted.map(([, move]) => (move as { text?: string }).text)).toEqual(['a', 'ab', 'abc']);
  });

  it('tells the port each time a persona is done', async () => {
    const world = fake();
    const run = swarmLive(world.port);

    await run.start([ada, bo], scripted({ kind: ActionKind.Done, success: true, summary: 'ok' }), ALLOW);

    expect(world.done.sort()).toEqual(['ada', 'bo']);
  });

  it('restores the cards when the run ends and when it is stopped', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    await run.start([ada], scripted({ kind: ActionKind.Done, success: true, summary: 'ok' }), ALLOW);
    expect(world.restored).toEqual(['/']);

    run.stop();

    expect(run.phase).toBe(RunPhase.Idle);
    expect(run.summary).toBeNull();
    expect(run.notes).toEqual([]);
  });

  it('shows each persona mood on its cursor, starting from the trait', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    let skeptic: number | undefined;
    const pilot: Pilot = { decide: async (turn) => ((skeptic = run.cursors.find((c) => c.persona.id === 'ada')?.mood?.patience), { kind: ActionKind.Done, success: true, summary: 'ok' }) };

    await run.start([{ ...ada, trait: Trait.Skeptical }], pilot, ALLOW);

    expect(skeptic).toBe(35);
  });

  it('keeps the timeline, the verdict and the worst page in the summary', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const verdict = { wouldBuy: Buy.Maybe, wouldSignUp: true, needFit: 4, price: null, trust: 4, topObjection: 'x', changeMyMind: 'y', quote: 'q', nps: 7 };

    await run.start([ada], scripted({ kind: ActionKind.Done, success: true, summary: 'ok', verdict }), ALLOW);

    const [row] = run.summary!.personas;
    expect(row.verdict?.nps).toBe(7);
    expect(row.timeline?.length).toBeGreaterThan(0);
  });

  it('tints a note by the frustration of the persona when it is left', async () => {
    const world = fake();
    const run = swarmLive(world.port);
    const pilot: Pilot = { decide: async (_t, say) => (await say('Nope', Severity.Blocker), { kind: ActionKind.Done, success: false, summary: 'x' }) };

    await run.start([ada], pilot, ALLOW);

    expect((run.summary!.findings[0] as { heat: number }).heat).toBeCloseTo(0.1, 5);
  });
});

describe('rankFindings', () => {
  it('puts the notes on the pages where the mood dropped most first', () => {
    const note = (route: string) => ({ route }) as never;

    expect(rankFindings([note('/a'), note('/b'), note('/c')], ['/b?x=1']).map((n: { route: string }) => n.route)).toEqual(['/b', '/a', '/c']);
  });
});
