import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { mcpPilot } from './mcp-pilot';
import { ActionKind, type Turn } from './types';

const turn: Turn = { persona: { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 5 }, step: 1, stepsLeft: 4, last: null, url: '/', title: '', text: '', screenshot: null, elements: [] };

describe('mcpPilot', () => {
  it('offers the turn and waits for the act of the agent', async () => {
    const offered: Turn[] = [];
    const pilot = mcpPilot((t) => void offered.push(t));

    const deciding = pilot.decide(turn, async () => undefined);
    pilot.deliver('ada', { kind: ActionKind.Click, ref: 'e1' });

    expect(offered).toEqual([turn]);
    expect(await deciding).toEqual({ kind: ActionKind.Click, ref: 'e1' });
  });

  it('turns a note into a say and keeps waiting for the real action', async () => {
    const said: [string, Severity][] = [];
    const pilot = mcpPilot(() => undefined);
    let settled = false;

    const deciding = pilot.decide(turn, async (text, severity) => void said.push([text, severity])).then((move) => ((settled = true), move));
    pilot.deliver('ada', { kind: ActionKind.Note, text: 'Label unclear', severity: Severity.Friction });
    await Promise.resolve();

    expect(said).toEqual([['Label unclear', Severity.Friction]]);
    expect(settled).toBe(false);
    pilot.deliver('ada', { kind: ActionKind.Done, success: true, summary: 'ok' });
    expect(await deciding).toMatchObject({ kind: ActionKind.Done });
  });

  it('ignores an act for a persona that is not waiting', () => {
    const pilot = mcpPilot(() => undefined);

    expect(() => pilot.deliver('ghost', { kind: ActionKind.Click, ref: 'e1' })).not.toThrow();
  });

  it('gives up every waiting persona when released', async () => {
    const pilot = mcpPilot(() => undefined);
    const deciding = pilot.decide(turn, async () => undefined);

    pilot.release();

    expect(await deciding).toMatchObject({ kind: ActionKind.Done, success: false });
  });
});
