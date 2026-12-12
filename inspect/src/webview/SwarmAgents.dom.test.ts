import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Phase, type Summary } from './swarm-engine';
import { swarmDock, type DockSource } from './swarm-dock.svelte';
import { RunPhase } from './swarm-run.svelte';
import { Screen } from './swarm-scenario';
import { startMood } from '../swarm/mood';
import { PilotKind } from './swarm-setup';
import SwarmAgents from './SwarmAgents.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ada = { id: 'ada', name: 'Ada', goal: 'Find the price', screen: Screen.Phone, color: '#f60', initial: 'A' };
const summary: Summary = { personas: [{ persona: ada, success: true, steps: 2, summary: 'Found it' }], findings: [] };
const base = (): DockSource => ({ routes: ['/', '/pricing'], canReplay: false, phase: RunPhase.Idle, summary: null, cursors: [], start: () => undefined, stop: () => undefined, replay: () => undefined, focus: () => undefined, fix: () => undefined });

function show(source: DockSource | null) {
  const dock = swarmDock();
  source && dock.attach(source);
  mounted = mount(SwarmAgents, { target: document.body, props: { dock } });
  flushSync();
}

const has = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) !== null;

describe('the agents tab', () => {
  it('shows the run a start from outside creates', () => {
    const dock = swarmDock();
    dock.attach({ ...base(), start: () => dock.attach({ ...base(), phase: RunPhase.Running, cursors: [{ persona: ada, point: { x: 0, y: 0 }, phase: Phase.Waiting }] }) });
    mounted = mount(SwarmAgents, { target: document.body, props: { dock } });
    flushSync();
    expect(has('swarm-setup')).toBe(true);

    dock.start([{ goal: 'Find the price', screen: Screen.Phone }], '/', PilotKind.Agent);
    flushSync();

    expect(has('swarm-setup')).toBe(false);
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('Ada');
  });

  it('asks to open Flows when no canvas is attached', () => {
    show(null);

    expect(has('swarm-empty')).toBe(true);
  });

  it('shows the setup while idle', () => {
    show(base());

    expect(has('swarm-setup')).toBe(true);
  });

  it('shows each persona live while running', () => {
    show({ ...base(), phase: RunPhase.Running, cursors: [{ persona: ada, point: { x: 0, y: 0 }, phase: Phase.Moving, mood: startMood(), crumbs: ['/', '/pricing'] }] });

    expect(has('swarm-setup')).toBe(false);
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('Ada');
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('/ › /pricing');
  });

  it('shows the summary when done', () => {
    show({ ...base(), phase: RunPhase.Done, summary });

    expect(has('swarm-panel')).toBe(true);
  });
});
