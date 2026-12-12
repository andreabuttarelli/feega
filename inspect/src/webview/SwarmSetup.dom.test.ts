import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Screen } from './swarm-scenario';
import SwarmSetup from './SwarmSetup.svelte';
import { PilotKind, type GoalRow } from './swarm-setup';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function show(extra: { onreplay?: () => void; routes?: string[] } = {}) {
  const started: unknown[][] = [];
  mounted = mount(SwarmSetup, { target: document.body, props: { onstart: (rows: GoalRow[], start: string, pilot: PilotKind) => started.push([rows, start, pilot]), onclose: () => undefined, ...extra } });
  flushSync();

  return started;
}

const click = (testid: string, at = 0) => {
  (document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)[at]).click();
  flushSync();
};

describe('the swarm setup', () => {
  it('cannot start before a goal is typed', () => {
    show();

    expect(document.querySelector<HTMLButtonElement>('[data-testid="swarm-start"]')!.disabled).toBe(true);
  });

  it('starts with the typed goal and the chosen device', () => {
    const started = show();
    const input = document.querySelector<HTMLInputElement>('[data-testid="swarm-goal"]')!;
    input.value = 'Sign up';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    click('swarm-device');
    click('swarm-start');

    expect(started).toEqual([[[{ goal: 'Sign up', screen: Screen.Phone }], '/', PilotKind.Agent]]);
  });

  it('fills the first empty row from a suggested persona, then adds rows', () => {
    const started = show();
    click('swarm-suggested', 0);
    click('swarm-suggested', 1);
    click('swarm-start');

    expect((started[0][0] as GoalRow[])).toHaveLength(2);
    expect((started[0][0] as GoalRow[])[0].goal).toMatch(/Sign up/);
  });

  it('can start with the built-in demo pilot and from a chosen page', () => {
    const started = show({ routes: ['/', '/pricing'] });
    const input = document.querySelector<HTMLInputElement>('[data-testid="swarm-goal"]')!;
    input.value = 'Find price';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    const select = document.querySelector<HTMLSelectElement>('[data-testid="swarm-start-page"]')!;
    select.value = '/pricing';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    click('swarm-start-demo');

    expect(started[0].slice(1)).toEqual(['/pricing', PilotKind.Demo]);
  });

  it('offers a replay of the saved test only when there is one', () => {
    show();
    expect(document.querySelector('[data-testid="swarm-replay"]')).toBeNull();
    unmount(mounted!);
    document.body.innerHTML = '';
    show({ onreplay: () => undefined });

    expect(document.querySelector('[data-testid="swarm-replay"]')).not.toBeNull();
  });
});
