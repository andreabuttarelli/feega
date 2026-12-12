import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { runSwarm, type Card } from './director';
import { ActionKind, Role, type LivePersona, type Move, type Observation, type Pilot, type Turn } from './types';

const ada: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 3 };
const bo: LivePersona = { ...ada, id: 'bo', name: 'Bo', start: '/pricing', maxSteps: 2 };
const page: Observation = { url: '/', title: 'Home', text: 'Hello', screenshot: null, elements: [{ ref: 'e0', text: 'Start', role: Role.Button, rect: { x: 0, y: 0, w: 10, h: 10 } }] };

function rig(pilot: Pilot, allowed = (_url: string) => true, signal?: AbortSignal) {
  const log: string[] = [];
  const card: Card = {
    observe: async (p) => (log.push(`observe ${p.id}`), page),
    perform: async (p, move) => (log.push(`${p.id} ${move.kind}`), { ok: move.kind !== ActionKind.Go }),
    note: async (p, text, severity) => void log.push(`${p.id} note ${severity} ${text}`),
    finish: async (p, result) => void log.push(`${p.id} finish ${result.success} ${result.steps}`)
  };

  return { log, run: (personas = [ada]) => runSwarm({ personas, card, pilot, allowed, signal }) };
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
    expect(results).toEqual([{ persona: 'ada', success: true, summary: 'Signed up', steps: 2 }]);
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
});
