import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { ProjectKind, ProjectStatus, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
const project = (key: string): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: null });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = () => {
  const onsave = vi.fn();
  const ondrag = vi.fn();
  mounted = mount(SideRail, {
    target: document.body,
    props: { open: true, width: 288, onsave, ondrag, projects: [project('shop')], chats: [], currentChat: null, currentProject: 'shop', account: null, team: null, usage: null, onact: vi.fn(), waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing: null, onpair: vi.fn(), logo }
  });
  flushSync();

  return { onsave, ondrag };
};

const edge = () => document.querySelector<HTMLElement>('[data-testid=rail-edge]')!;
const rail = () => document.querySelector<HTMLElement>('[data-testid=side-rail]')!;
const at = (type: string, clientX: number) => edge().dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX }));
const press = (key: string) => edge().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

describe('resizing the sidebar from its edge', () => {
  it('moves the width while dragging and saves it once at the end', () => {
    const { onsave, ondrag } = show();

    expect(edge().getAttribute('role')).toBe('separator');
    expect(edge().getAttribute('aria-orientation')).toBe('vertical');
    expect(edge().getAttribute('aria-valuenow')).toBe('288');

    at('pointerdown', 300);
    flushSync();
    expect(ondrag).toHaveBeenCalledWith(true);

    at('pointermove', 340);
    flushSync();
    expect(rail().style.width).toBe('328px');
    expect(onsave).not.toHaveBeenCalled();

    at('pointermove', 2000);
    flushSync();
    expect(rail().style.width).toBe('480px');
    expect(onsave).not.toHaveBeenCalled();

    at('pointerup', 2000);
    flushSync();
    expect(onsave).toHaveBeenCalledTimes(1);
    expect(onsave).toHaveBeenCalledWith(480);
    expect(ondrag).toHaveBeenLastCalledWith(false);
  });

  it('moves with the keyboard and resets on double click', () => {
    const { onsave } = show();

    press('ArrowLeft');
    flushSync();
    expect(rail().style.width).toBe('272px');
    expect(onsave).toHaveBeenLastCalledWith(272);

    edge().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    flushSync();
    expect(rail().style.width).toBe('288px');
    expect(onsave).toHaveBeenLastCalledWith(288);
  });
});
