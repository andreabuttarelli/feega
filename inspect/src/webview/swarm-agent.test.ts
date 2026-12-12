import { describe, expect, it } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { Screen } from './swarm-scenario';
import { agentLink } from './swarm-agent';
import { ActionKind, type LivePersona, type Turn } from '../swarm/types';

const ada: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 5 };
const turn: Turn = { persona: ada, step: 1, stepsLeft: 4, last: null, url: '/', title: '', text: '', screenshot: null, elements: [] };

describe('agentLink', () => {
  it('tells the host about the run, each turn and each finished persona', async () => {
    const sent: HostMessage[] = [];
    const link = agentLink((m) => void sent.push(m));

    link.begin([ada]);
    const deciding = link.pilot.decide(turn, async () => undefined);
    link.pilot.deliver('ada', { kind: ActionKind.Done, success: true, summary: 'ok' });
    await deciding;
    link.finish({ persona: 'ada', success: true, summary: 'ok', steps: 1 });

    expect(sent.map((m) => m.kind)).toEqual([ToHost.SwarmBegin, ToHost.SwarmTurn, ToHost.SwarmFinish]);
  });

  it('lets the host go and lets every waiting persona give up when stopped', async () => {
    const sent: HostMessage[] = [];
    const link = agentLink((m) => void sent.push(m));
    const deciding = link.pilot.decide(turn, async () => undefined);

    link.stop();

    expect(await deciding).toMatchObject({ kind: ActionKind.Done, success: false });
    expect(sent.at(-1)?.kind).toBe(ToHost.SwarmStop);
  });
});
