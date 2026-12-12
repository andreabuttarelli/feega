import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Phase, type Summary } from './swarm-engine';
import { swarmDock, type DockSource } from './swarm-dock.svelte';
import { RunPhase } from './swarm-run.svelte';
import { Screen } from './swarm-scenario';
import { startMood } from '../swarm/mood';
import { PilotKind } from './swarm-setup';
import type { PastRun } from './swarm-runs';
import SwarmTests from './SwarmTests.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ada = { id: 'ada', name: 'Ada', goal: 'Find the price', screen: Screen.Phone, color: '#f60', initial: 'A' };
const summary: Summary = { personas: [{ persona: ada, success: true, steps: 2, summary: 'Found it' }], findings: [] };
const base = (): DockSource => ({ routes: ['/', '/pricing'], canReplay: false, phase: RunPhase.Idle, summary: null, cursors: [], start: () => undefined, stop: () => undefined, replay: () => undefined, focus: () => undefined, fix: () => undefined });

function show(source: DockSource | null, runs: PastRun[] = []) {
  const dock = swarmDock();
  dock.restore(runs);
  source && dock.attach(source);
  mounted = mount(SwarmTests, { target: document.body, props: { dock } });
  flushSync();
}

const has = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) !== null;

describe('the tests tab', () => {
  it('shows the run a start from outside creates', () => {
    const dock = swarmDock();
    dock.attach({ ...base(), start: () => dock.attach({ ...base(), phase: RunPhase.Running, cursors: [{ persona: ada, point: { x: 0, y: 0 }, phase: Phase.Waiting }] }) });
    mounted = mount(SwarmTests, { target: document.body, props: { dock } });
    flushSync();
    expect(has('swarm-empty')).toBe(true);

    dock.start([{ goal: 'Find the price', screen: Screen.Phone }], '/', PilotKind.Agent);
    flushSync();

    expect(has('swarm-empty')).toBe(false);
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('Ada');
  });

  it('asks to open Flows when no canvas is attached, and still offers the prompt', () => {
    show(null);

    expect(has('swarm-no-canvas')).toBe(true);
    expect(has('swarm-copy-prompt')).toBe(true);
    expect(has('swarm-start-demo')).toBe(false);
  });

  it('shows an empty state with no setup form while idle', () => {
    show(base());

    expect(document.querySelector('[data-testid=swarm-empty]')?.textContent).toContain('Ask your agent to test your app with a few personas');
    expect(has('swarm-setup')).toBe(false);
    expect(has('swarm-goal')).toBe(false);
  });

  it('copies the example prompt', async () => {
    const written: string[] = [];
    Object.assign(navigator, { clipboard: { writeText: async (text: string) => written.push(text) } });
    show(base());
    document.querySelector<HTMLElement>('[data-testid=swarm-copy-prompt]')!.click();

    expect(written[0]).toMatch(/3 personas/);
  });

  it('starts the free demo pilot with the default personas', () => {
    const started: unknown[][] = [];
    show({ ...base(), start: (...args) => started.push(args) });
    document.querySelector<HTMLElement>('[data-testid=swarm-start-demo]')!.click();

    expect(started).toHaveLength(1);
    expect(started[0][0]).toHaveLength(3);
    expect(started[0][1]).toBe('/');
    expect(started[0][2]).toBe(PilotKind.Demo);
  });

  it('lists the past runs with the date, the people and how many would buy', () => {
    show(base(), [{ at: Date.UTC(2026, 11, 12, 10, 0), names: ['Ada', 'Bo'], yes: 1, total: 2, report: '# UX test' }]);

    const text = document.querySelector('[data-testid=swarm-past-run]')?.textContent ?? '';
    expect(text).toContain('Ada, Bo');
    expect(text).toContain('1 of 2 would buy');
    expect(text).toContain('# UX test');
  });

  it('shows each persona live while running', () => {
    show({ ...base(), phase: RunPhase.Running, cursors: [{ persona: ada, point: { x: 0, y: 0 }, phase: Phase.Moving, mood: startMood(), crumbs: ['/', '/pricing'] }] });

    expect(has('swarm-empty')).toBe(false);
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('Ada');
    expect(document.querySelector('[data-testid=swarm-live-person]')?.textContent).toContain('/ › /pricing');
  });

  it('shows the summary when done', () => {
    show({ ...base(), phase: RunPhase.Done, summary });

    expect(has('swarm-panel')).toBe(true);
  });
});
