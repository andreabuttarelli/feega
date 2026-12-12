import { describe, expect, it } from 'vitest';
import { swarmDock, type DockSource } from './swarm-dock.svelte';
import { RunPhase } from './swarm-run.svelte';
import { Screen } from './swarm-scenario';
import { PilotKind } from './swarm-setup';

const source = (): DockSource => ({ routes: ['/'], canReplay: false, phase: RunPhase.Idle, summary: null, cursors: [], start: () => undefined, stop: () => undefined, replay: () => undefined, focus: () => undefined, fix: () => undefined });

describe('the swarm dock', () => {
  it('has no source until a canvas attaches', () => {
    expect(swarmDock().source).toBeNull();
  });

  it('exposes the attached source and drops it on detach', () => {
    const dock = swarmDock();
    const one = source();
    const detach = dock.attach(one);

    expect(dock.source).toBe(one);
    detach();
    expect(dock.source).toBeNull();
  });

  it('keeps a newer source when an older one detaches late', () => {
    const dock = swarmDock();
    const detach = dock.attach(source());
    const newer = source();
    dock.attach(newer);
    detach();

    expect(dock.source).toBe(newer);
  });

  it('counts every ask to open the agents tab', () => {
    const dock = swarmDock();
    dock.open();
    dock.open();

    expect(dock.asked).toBe(2);
  });
});

describe('the dock actions shared by the tab, the MCP and the in-app agent', () => {
  const rows = [{ goal: 'Find the price', screen: Screen.Phone }];

  it('refuses to start when no canvas is attached', () => {
    expect(swarmDock().start(rows, '/', PilotKind.Agent)).toMatchObject({ ok: false });
  });

  it('refuses to start without a goal', () => {
    const dock = swarmDock();
    dock.attach(source());

    expect(dock.start([{ goal: '  ', screen: Screen.Desktop }], '/', PilotKind.Agent)).toMatchObject({ ok: false });
  });

  it('starts the run on the canvas and asks for the agents tab', () => {
    const dock = swarmDock();
    const started: unknown[][] = [];
    dock.attach({ ...source(), start: (...args) => started.push(args) });

    expect(dock.start(rows, '/', PilotKind.Demo)).toEqual({ ok: true });
    expect(started).toEqual([[rows, '/', PilotKind.Demo]]);
    expect(dock.asked).toBe(1);
  });

  it('stops the run', () => {
    const dock = swarmDock();
    let stops = 0;
    dock.attach({ ...source(), stop: () => stops++ });

    expect(dock.stop()).toEqual({ ok: true });
    expect(stops).toBe(1);
  });

  it('has no report before the run is done, and the markdown after', () => {
    const dock = swarmDock();
    dock.attach(source());
    expect(dock.report()).toMatchObject({ ok: false });

    const done = swarmDock();
    done.attach({ ...source(), summary: { personas: [], findings: [] } });
    expect(done.report()).toMatchObject({ ok: true, report: expect.any(String) });
  });
});

describe('the runs the dock remembers', () => {
  const run = { at: 1, names: ['Ada'], yes: 1, total: 1, report: '# UX test' };

  it('keeps a finished run first', () => {
    const dock = swarmDock();
    dock.record(run);
    dock.record({ ...run, at: 2 });

    expect(dock.runs.map((one) => one.at)).toEqual([2, 1]);
  });

  it('comes back from what was saved', () => {
    const dock = swarmDock();
    dock.restore([run]);

    expect(dock.runs).toEqual([run]);
  });
});

describe('the results panel', () => {
  it('opens when a test is asked for, and closes and toggles by hand', () => {
    const shared = swarmDock();

    shared.open();
    expect(shared.panel).toBe(true);

    shared.hidePanel();
    expect(shared.panel).toBe(false);

    shared.togglePanel();
    expect(shared.panel).toBe(true);
  });
});
