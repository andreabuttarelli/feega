import { describe, expect, it } from 'vitest';
import { swarmDock, type DockSource } from './swarm-dock.svelte';
import { RunPhase } from './swarm-run.svelte';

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
