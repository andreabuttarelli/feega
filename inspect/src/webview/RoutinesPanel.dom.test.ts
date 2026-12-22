import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoutineRow } from '../host/routines/rows';
import { TriggerKind } from '../host/routines/routine';
import { Outcome } from '../host/routines/store';
import RoutinesPanel from './RoutinesPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const NOW = Date.parse('2026-12-20T10:00:00.000Z');

const row = (patch: Partial<RoutineRow> = {}): RoutineRow => ({ id: 'weekly', name: 'Weekly check', enabled: true, trigger: 'Schedule 0 9 * * 1', agent: 'growth', scope: ['/pricing'], next: NOW + 30 * 60_000, runsToday: 1, runsPerDay: 3, hook: null, needsHost: false, history: [{ at: '2026-12-20T09:00:00.000Z', trigger: TriggerKind.Cron, outcome: Outcome.Proposed, tokens: 1200, proposals: ['p1'] }], ...patch });

function show(rows: RoutineRow[], handlers: Partial<{ onrun: (id: string) => void; onenable: (id: string, enabled: boolean) => void; oncopy: (text: string) => void }> = {}) {
  mounted = mount(RoutinesPanel, { target: document.body, props: { routines: rows, now: NOW, onrun: () => undefined, onenable: () => undefined, oncopy: () => undefined, ...handlers } });
  flushSync();
}

const click = (selector: string) => {
  (document.querySelector(selector) as HTMLElement).click();
  flushSync();
};

describe('routines panel problems', () => {
  it('shows each file it could not read with the reason', () => {
    mounted = mount(RoutinesPanel, { target: document.body, props: { routines: [], problems: [{ id: 'broken', problem: 'The agent is missing.' }], now: NOW, onrun: () => undefined, onenable: () => undefined, oncopy: () => undefined } });
    flushSync();

    const line = document.querySelector('[data-testid="routine-problem"]');

    expect(line?.textContent).toContain('broken.json');
    expect(line?.textContent).toContain('The agent is missing.');
  });

  it('shows no problem block when every file reads', () => {
    show([row()]);

    expect(document.querySelector('[data-testid="routine-problem"]')).toBeNull();
  });
});

describe('routines panel', () => {
  it('lists a routine with its trigger, next run, cap and last run', () => {
    show([row()]);

    expect(document.querySelector('[data-testid="routine-row"]')?.textContent).toContain('Weekly check');
    expect(document.querySelector('[data-testid="routine-row"]')?.textContent).toContain('Schedule 0 9 * * 1');
    expect(document.querySelector('[data-testid="routine-next"]')?.textContent).toBe('Next in 30 min');
    expect(document.querySelector('[data-testid="routine-cap"]')?.textContent).toBe('1 of 3 runs today');
    expect(document.querySelector('[data-testid="routine-run-line"]')?.textContent).toContain('Proposed a change · 1200 tokens · 1 proposal');
  });

  it('asks the host to run now and to switch a routine off', () => {
    const onrun = vi.fn();
    const onenable = vi.fn();
    show([row()], { onrun, onenable });

    click('[data-testid="routine-run"]');
    click('[data-testid="routine-toggle"]');

    expect(onrun).toHaveBeenCalledWith('weekly');
    expect(onenable).toHaveBeenCalledWith('weekly', false);
  });

  it('shows the webhook url with copy, or says a host is needed', () => {
    const oncopy = vi.fn();
    show([row({ id: 'a', hook: { url: 'https://oh.feega.app/api/v1/routines/hook/hk_1', secret: 'whsec_1' } }), row({ id: 'b', needsHost: true })], { oncopy });

    click('[aria-label="Copy secret"]');

    expect(oncopy).toHaveBeenCalledWith('whsec_1');
    expect(document.querySelector('[data-routine="a"] [data-testid="routine-hook"]')?.textContent).toContain('/hook/hk_1');
    expect(document.querySelector('[data-routine="b"] [data-testid="routine-needs-host"]')?.textContent).toContain('npx feega host');
  });

  it('says a host is needed only for a routine that is on, with the command to copy', () => {
    const oncopy = vi.fn();
    show([row({ id: 'on', needsHost: true }), row({ id: 'off', enabled: false, needsHost: true })], { oncopy });

    click('[data-routine="on"] [aria-label="Copy command"]');

    expect(oncopy).toHaveBeenCalledWith('npx feega host');
    expect(document.querySelector('[data-routine="off"] [data-testid="routine-needs-host"]')).toBeNull();
  });

  it('says so when there are no routines', () => {
    show([]);

    expect(document.querySelector('[data-testid="routines-empty"]')).not.toBeNull();
  });
});
