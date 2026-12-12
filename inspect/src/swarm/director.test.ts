import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { runSwarm, type Card } from './director';
import { Trait } from './mood';
import { Buy } from './verdict';
import { ActionKind, Role, type LivePersona, type Move, type Observation, type Pilot, type Turn } from './types';

const ada: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 3 };
const bo: LivePersona = { ...ada, id: 'bo', name: 'Bo', start: '/pricing', maxSteps: 2 };
const VERDICT = { wouldBuy: Buy.No, wouldSignUp: false, needFit: 2, price: null, trust: 2, topObjection: 'x', changeMyMind: 'y', quote: 'q', nps: 1 };
const page: Observation = { url: '/', title: 'Home', text: 'Hello', screenshot: null, elements: [{ ref: 'e0', text: 'Start', role: Role.Button, rect: { x: 0, y: 0, w: 10, h: 10 } }] };

function rig(pilot: Pilot, allowed = (_url: string) => true, signal?: AbortSignal) {
  const log: string[] = [];
  const moods: [string, number, Record<string, number>, string[]][] = [];
  const card: Card = {
    observe: async (p) => (log.push(`observe ${p.id}`), page),
    perform: async (p, move) => (log.push(`${p.id} ${move.kind}`), { ok: move.kind !== ActionKind.Go }),
    note: async (p, text, severity) => void log.push(`${p.id} note ${severity} ${text}`),
    mood: (p, point) => void moods.push([p.id, point.step, { ...point.mood }, point.reasons.map((r) => `${r.source}:${r.reason}`)]),
    finish: async (p, result) => void log.push(`${p.id} finish ${result.success} ${result.steps}`)
  };

  return { log, moods, run: (personas = [ada]) => runSwarm({ personas, card, pilot, allowed, signal }) };
}

const scripted = (...moves: Move[]): Pilot => {
  const seen = new Map<string, number>();

  return { decide: async (turn) => moves[(seen.set(turn.persona.id, (seen.get(turn.persona.id) ?? -1) + 1), seen.get(turn.persona.id)!)] };
};

describe('runSwarm', () => {
  it('observes, asks the pilot, performs, until the pilot is done', async () => {
    const { log, run } = rig(scripted({ kind: ActionKind.Click, ref: 'e0' }, { kind: ActionKind.Done, success: true, summary: 'Signed up' }));

    const results = await run();

    expect(log).toEqual(['observe ada', 'ada click', 'observe ada', 'ada finish true 2']);
    expect(results[0]).toMatchObject({ persona: 'ada', success: true, summary: 'Signed up', steps: 2 });
  });

  it('stops a persona at its max step count', async () => {
    const { run } = rig({ decide: async () => ({ kind: ActionKind.Scroll, dy: 300 }) });

    const [result] = await run();

    expect(result.success).toBe(false);
    expect(result.steps).toBe(3);
    expect(result.summary).toMatch(/3 steps/);
  });

  it('tells the pilot how many steps are left and what happened last', async () => {
    const turns: Turn[] = [];
    const { run } = rig({ decide: async (turn) => (turns.push(turn), turn.step === 2 ? { kind: ActionKind.Done, success: false, summary: 'x' } : { kind: ActionKind.Go, url: '/a' }) });

    await run();

    expect(turns.map((t) => [t.step, t.stepsLeft, t.last])).toEqual([[1, 2, null], [2, 1, 'failed']]);
  });

  it('refuses a go outside the allowed origins and says so on the next turn', async () => {
    const turns: Turn[] = [];
    const { log, run } = rig({ decide: async (turn) => (turns.push(turn), turn.step === 1 ? { kind: ActionKind.Go, url: 'https://evil.example' } : { kind: ActionKind.Done, success: false, summary: 'x' }) }, (url) => !url.includes('evil'));

    await run();

    expect(log).not.toContain('ada go');
    expect(turns[1].last).toMatch(/not allowed/);
  });

  it('hands the pilot a way to leave notes at the persona', async () => {
    const { log, run } = rig({ decide: async (_turn, say) => (await say('Confusing label', Severity.Friction), { kind: ActionKind.Done, success: true, summary: 'ok' }) });

    await run();

    expect(log).toContain('ada note friction Confusing label');
  });

  it('ends a persona whose pilot fails, without stopping the others', async () => {
    const pilot: Pilot = { decide: async (turn) => (turn.persona.id === 'ada' ? Promise.reject(new Error('agent left')) : { kind: ActionKind.Done, success: true, summary: 'fine' }) };
    const { run } = rig(pilot);

    const results = await run([ada, bo]);

    expect(results.find((r) => r.persona === 'ada')).toMatchObject({ success: false, summary: 'agent left' });
    expect(results.find((r) => r.persona === 'bo')).toMatchObject({ success: true });
  });

  it('runs the personas at the same time', async () => {
    const order: string[] = [];
    const pilot: Pilot = { decide: async (turn) => (order.push(turn.persona.id), { kind: ActionKind.Done, success: true, summary: 'ok' }) };
    const { run } = rig(pilot);

    await run([ada, bo]);

    expect(order).toEqual(['ada', 'bo']);
  });

  it('stops everything when asked', async () => {
    const stop = new AbortController();
    stop.abort();
    const { log, run } = rig({ decide: async () => ({ kind: ActionKind.Scroll, dy: 1 }) }, () => true, stop.signal);

    const [result] = await run();

    expect(result.summary).toMatch(/stopped/i);
    expect(log).toEqual(['ada finish false 0']);
  });

  it('abandons a persona whose patience runs out, with the last reason, and asks for a closing verdict', async () => {
    const impatient: LivePersona = { ...ada, trait: Trait.Skeptical, maxSteps: 12 };
    const asked: (string | undefined)[] = [];
    const pilot: Pilot = { decide: async (turn) => (asked.push(turn.abandoned), turn.abandoned ? { kind: ActionKind.Done, success: false, summary: 'left', verdict: VERDICT } : { kind: ActionKind.Scroll, dy: 100 }) };
    const { run } = rig(pilot);

    const [result] = await run([impatient]);

    expect(result.abandoned).toBe(true);
    expect(result.success).toBe(false);
    expect(result.summary).toMatch(/^Abandoned at \/, step \d+: no progress/);
    expect(result.verdict?.nps).toBe(1);
    expect(asked.at(-1)).toBe('no progress');
    expect(result.steps).toBeLessThan(12);
  });

  it('abandons when frustration reaches 100 from the agent judgement', async () => {
    const pilot: Pilot = { decide: async (turn) => (turn.abandoned ? { kind: ActionKind.Done, success: false, summary: 'x' } : { kind: ActionKind.Scroll, dy: 1, mood: { delta: { frustration: 20 }, reason: 'This keeps failing' } }) };
    const { run } = rig(pilot);

    const [result] = await run([{ ...ada, maxSteps: 30 }]);

    expect(result.abandoned).toBe(true);
    expect(result.summary).toMatch(/This keeps failing/);
  });

  it('applies the agent deltas clamped to 20 and records them next to the rules', async () => {
    const pilot: Pilot = { decide: async () => ({ kind: ActionKind.Done, success: true, summary: 'ok', mood: { delta: { confusion: 90 }, reason: 'Could not follow it' } }) };
    const { run, moods } = rig(pilot);

    const [result] = await run();

    const last = moods.at(-1)!;
    expect(last[2].confusion).toBe(10 + 20);
    expect(last[3]).toEqual(['start:starts neutral', 'agent:Could not follow it', 'rule:goal reached']);
    expect(result.timeline).toHaveLength(1);
  });

  it('raises satisfaction when the persona reaches the goal', async () => {
    const { run, moods } = rig({ decide: async () => ({ kind: ActionKind.Done, success: true, summary: 'ok' }) });

    await run();

    expect(moods.at(-1)![2].satisfaction).toBe(80);
  });

  it('applies the fixed rules from what it sees, with no agent involved', async () => {
    const seen: Observation[] = [{ ...page, url: '/' }, { ...page, url: '/missing', text: '404 Not Found', loadMs: 3000 }];
    let at = 0;
    const { run, moods } = rig({ decide: async (turn) => (turn.step >= 2 ? { kind: ActionKind.Done, success: false, summary: 'x' } : { kind: ActionKind.Go, url: '/missing' }) });
    const result = await runSwarm({ personas: [ada], pilot: { decide: async (turn) => (turn.step >= 2 ? { kind: ActionKind.Done, success: false, summary: 'x' } : { kind: ActionKind.Go, url: '/missing' }) }, allowed: () => true, card: { observe: async () => seen[at++], perform: async () => ({ ok: true }), note: async () => undefined, mood: () => undefined, finish: async () => undefined } });

    expect(result[0].timeline[1].reasons.map((r) => r.reason)).toEqual(['slow page', 'page error']);
    expect(result[0].timeline[1].mood.frustration).toBe(10 + 25);
    expect(moods).toEqual([]);
    expect(run).toBeTypeOf('function');
  });
});

describe('persona starting mood', () => {
  it('starts from the mood of the persona profile instead of its trait', async () => {
    const mood = { patience: 11, satisfaction: 22, frustration: 33, confusion: 44 };
    const { run, moods } = rig({ decide: async () => ({ kind: ActionKind.Done, success: false, summary: 'x' }) });

    await run([{ ...ada, trait: Trait.Eager, mood }]);

    expect(moods[0][2]).toEqual(mood);
  });
});
