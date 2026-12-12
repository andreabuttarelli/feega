import { describe, expect, it } from 'vitest';
import { Phase, PACE, compile, cursorAt, dueAt, stateAt, summaryOf, type Ref } from './swarm-engine';
import { parseScenario, type Scenario } from './swarm-scenario';

const personas = [
  { id: 'marta', name: 'Marta', goal: 'wants the price', screen: 'phone', color: '#ff6a1a' },
  { id: 'luca', name: 'Luca', goal: 'first visit', screen: 'desktop', color: '#2f6bff' }
];
const click = (route: string, to: string) => ({ act: 'click', route, target: { text: 'Go', at: { x: 0.5, y: 0.2 } }, to });
const type = (value: string) => ({ act: 'type', route: '/signup', target: { text: 'Email', at: { x: 0.5, y: 0.5 } }, value });
const runs = [
  { persona: 'marta', startMs: 0, steps: [click('/', '/pricing'), click('/pricing', '/signup'), type('marta@example.com')], findings: [{ afterStep: 1, route: '/pricing', at: { x: 0.3, y: 0.3 }, note: 'Price below the fold', severity: 'friction' }], outcome: { success: false, summary: 'Gave up at signup' } },
  { persona: 'luca', startMs: 3000, steps: [click('/', '/about')], findings: [], outcome: { success: true, summary: 'Read about' } }
];
const scenario = parseScenario(JSON.stringify({ personas, runs })) as Scenario;
const timeline = compile(scenario);
const at = (id: string, t: number) => stateAt(timeline, t).find((s) => s.persona.id === id)!;

describe('compile', () => {
  it('keeps every move inside the human pace', () => {
    for (const segment of timeline.segments) {
      const move = segment.moveEnd - segment.moveStart;

      expect(move).toBeGreaterThanOrEqual(PACE.moveMinMs);
      expect(move).toBeLessThanOrEqual(PACE.moveMaxMs);
    }
  });

  it('pauses after every click before the next move', () => {
    const [first, second] = timeline.segments.filter((s) => s.persona === 'marta');

    expect(first.actEnd - first.moveEnd).toBeGreaterThanOrEqual(PACE.clickPauseMs);
    expect(second.moveStart).toBeGreaterThan(first.actEnd);
  });

  it('starts every persona at its own offset', () => {
    const first = (id: string) => timeline.segments.find((s) => s.persona === id)!.moveStart;

    expect(first('marta')).toBe(0);
    expect(first('luca')).toBe(3000);
  });

  it('is the same every time it is compiled', () => {
    expect(compile(scenario)).toEqual(timeline);
  });

  it('ends when the last persona is done', () => {
    expect(timeline.end).toBe(Math.max(...timeline.segments.map((s) => s.actEnd)));
  });
});

describe('stateAt', () => {
  it('keeps a persona hidden until its offset', () => {
    expect(at('luca', 1000).phase).toBe(Phase.Waiting);
  });

  it('moves, then acts, then moves on to the next step', () => {
    const [first, second] = timeline.segments.filter((s) => s.persona === 'marta');

    expect(at('marta', first.moveStart + 100)).toMatchObject({ phase: Phase.Moving, index: 0 });
    expect(at('marta', first.moveEnd + 100)).toMatchObject({ phase: Phase.Acting, index: 0 });
    expect(at('marta', second.moveStart + 100)).toMatchObject({ phase: Phase.Moving, index: 1 });
  });

  it('is done after the last step', () => {
    expect(at('marta', timeline.end + 1).phase).toBe(Phase.Done);
  });

  it('shows a finding only once its step is finished', () => {
    const second = timeline.segments.filter((s) => s.persona === 'marta')[1];

    expect(at('marta', second.actEnd - 1).findings).toHaveLength(0);
    expect(at('marta', second.actEnd + 1).findings).toHaveLength(1);
  });

  it('records a crossing once the click lands, not before', () => {
    const first = timeline.segments[0];

    expect(at('marta', first.moveEnd - 1).crossed).toEqual([]);
    expect(at('marta', first.moveEnd + 1).crossed).toEqual([{ from: '/', to: '/pricing', persona: 'marta' }]);
  });

  it('eases a move: slow start, slow end, never past the target', () => {
    const first = timeline.segments[0];
    const quarter = at('marta', first.moveStart + (first.moveEnd - first.moveStart) / 4).progress;
    const half = at('marta', first.moveStart + (first.moveEnd - first.moveStart) / 2).progress;

    expect(quarter).toBeLessThan(0.25);
    expect(half).toBeCloseTo(0.5, 5);
    expect(at('marta', first.moveEnd).progress).toBe(1);
  });
});

describe('dueAt', () => {
  it('hands out each landing exactly once across consecutive windows', () => {
    const windows = [0, 2000, 4000, 8000, timeline.end + 1];
    const landed = windows.slice(1).flatMap((to, i) => dueAt(timeline, windows[i], to));

    expect(landed).toHaveLength(timeline.segments.length);
  });

  it('names the step that lands', () => {
    const first = timeline.segments[0];

    expect(dueAt(timeline, first.moveEnd - 1, first.moveEnd)).toEqual([{ persona: 'marta', index: 0, step: first.step }]);
  });
});

describe('cursorAt', () => {
  const place = (ref: Ref) => ({ x: ref.route === '/' ? 0 : 1000, y: 100 });

  it('hides a persona that has not started', () => {
    expect(cursorAt(at('luca', 0), place)).toBeNull();
  });

  it('rests on the target while acting', () => {
    const first = timeline.segments[0];

    expect(cursorAt(at('marta', first.moveEnd + 50), place)).toEqual({ x: 0, y: 100 });
  });

  it('travels from the last target to the next without leaving a fixed arc', () => {
    const second = timeline.segments.filter((s) => s.persona === 'marta')[1];
    const mid = cursorAt(at('marta', (second.moveStart + second.moveEnd) / 2), place)!;

    expect(mid.x).toBeGreaterThan(300);
    expect(mid.x).toBeLessThan(700);
    expect(Math.abs(mid.y - 100)).toBeLessThanOrEqual(1000 * 0.1);
  });
});

describe('summaryOf', () => {
  it('reports success per persona and every finding with its author', () => {
    const summary = summaryOf(scenario);

    expect(summary.personas.map((p) => [p.persona.id, p.success, p.steps])).toEqual([['marta', false, 3], ['luca', true, 1]]);
    expect(summary.findings).toEqual([expect.objectContaining({ persona: expect.objectContaining({ id: 'marta' }), note: 'Price below the fold', route: '/pricing' })]);
  });
});
