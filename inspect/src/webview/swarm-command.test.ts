import { describe, expect, it } from 'vitest';
import { CmdKind } from '../swarm/command';
import { swarmDock } from './swarm-dock.svelte';
import { runCmd } from './swarm-command';
import { RunPhase } from './swarm-run.svelte';
import { Screen } from './swarm-scenario';
import { PilotKind } from './swarm-setup';

function attached() {
  const dock = swarmDock();
  const calls: unknown[][] = [];
  dock.attach({ routes: ['/home', '/pricing'], canReplay: false, phase: RunPhase.Idle, summary: null, cursors: [], start: (...args) => calls.push(args), stop: () => calls.push(['stop']), replay: () => undefined, focus: () => undefined, fix: () => undefined });

  return { dock, calls };
}

describe('a swarm command from the host', () => {
  it('starts personas with their own name, device and start page', () => {
    const { dock, calls } = attached();

    const reply = runCmd(dock, { kind: CmdKind.Start, pilot: PilotKind.Agent, personas: [{ name: 'Mia', goal: 'Find the price', device: Screen.Phone, start: '/pricing' }, { goal: 'Sign up' }] });

    expect(reply).toEqual({ ok: true });
    expect(calls).toEqual([[[{ goal: 'Find the price', screen: Screen.Phone, name: 'Mia', start: '/pricing' }, { goal: 'Sign up', screen: Screen.Desktop, name: undefined, start: undefined }], '/home', PilotKind.Agent]]);
  });

  it('stops the run', () => {
    const { dock, calls } = attached();

    expect(runCmd(dock, { kind: CmdKind.Stop })).toEqual({ ok: true });
    expect(calls).toEqual([['stop']]);
  });

  it('says there is no report yet', () => {
    expect(runCmd(attached().dock, { kind: CmdKind.Report })).toMatchObject({ ok: false });
  });
});
