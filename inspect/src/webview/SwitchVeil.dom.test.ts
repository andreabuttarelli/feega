import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { IDLE, SwitchPhase, type TreeSwitch } from '../host/tree-switch';
import SwitchVeil from './SwitchVeil.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const veil = (switching: TreeSwitch, runs: { id: string; agent: string; chat: string | null }[] = []) => {
  mounted = mount(SwitchVeil, { target: document.body, props: { switching, runs } });
  flushSync();
};

describe('the switch veil', () => {
  it('covers the editor and names the agent being followed', () => {
    veil({ phase: SwitchPhase.Moving, run: 'r1', error: null }, [{ id: 'r1', agent: 'Claude Code', chat: null }]);

    expect(q('switch-veil')).not.toBeNull();
    expect(q('switch-veil-text')?.textContent).toBe('Following Claude Code…');
  });

  it('says it is switching when no run is involved', () => {
    veil({ phase: SwitchPhase.Moving, run: null, error: null });

    expect(q('switch-veil-text')?.textContent).toBe('Switching…');
  });

  it('shows the followed agent avatar', () => {
    veil({ phase: SwitchPhase.Moving, run: 'r1', error: null }, [{ id: 'r1', agent: 'Claude Code', chat: null }]);

    expect(q('agent-avatar')).not.toBeNull();
  });

  it('has no avatar for a plain branch change', () => {
    veil({ phase: SwitchPhase.Moving, run: null, error: null });

    expect(q('agent-avatar')).toBeNull();
  });

  it('is absent when nothing is moving', () => {
    veil(IDLE);

    expect(q('switch-veil')).toBeNull();
  });

  it('shows a failure that no banner owns', () => {
    veil({ phase: SwitchPhase.Failed, run: null, error: 'The dev server stopped' });

    expect(q('switch-veil')).toBeNull();
    expect(q('switch-error')?.textContent).toContain('The dev server stopped');
  });
});
