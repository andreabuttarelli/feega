import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RoutinesPanel from './RoutinesPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('RoutinesPanel', () => {
  it('calls an agent by its name', () => {
    const row = { id: 'weekly', name: 'Weekly digest', enabled: true, trigger: 'Every Monday', agent: 'growth-lead', scope: ['/'], prompt: 'x', model: 'Feego', next: null, runsToday: 0, runsPerDay: 3, hook: null, history: [], needsHost: false };
    mounted = mount(RoutinesPanel, { target: document.body, props: { routines: [row as never], agents: [{ slug: 'growth-lead', name: 'Growth Lead' }], now: 0, tohost: vi.fn(), onask: vi.fn() } });
    flushSync();

    expect(document.body.textContent).toContain('Every Monday · Growth Lead · Feego');
  });
});
