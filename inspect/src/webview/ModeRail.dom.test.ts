import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ModeRail from './ModeRail.svelte';
import { SWITCH_SHOWN, SwitchMode } from './editor-mode';
import { NavIcon, NavTargetKind, type NavPin } from '../host/nav/nav-spec';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const rail = (mode: SwitchMode, onmode: (next: SwitchMode) => void = () => undefined, modes = true) => {
  mounted = mount(ModeRail, { target: document.body, props: { mode, onmode, modes } });
  flushSync();
};

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="editor-modes"] button')];
const lit = () => buttons().filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.getAttribute('data-mode'));

describe('the mode rail', () => {
  it('has one icon per released mode, in table order', () => {
    rail(SwitchMode.Design);

    expect(buttons().map((b) => b.getAttribute('data-mode'))).toEqual(SWITCH_SHOWN);
  });

  it('orders Editor, Flows, Boards, Design system, Data', () => {
    rail(SwitchMode.Design);

    expect(buttons().map((b) => b.getAttribute('data-mode'))).toEqual([
      SwitchMode.Design,
      SwitchMode.Flows,
      SwitchMode.Boards,
      SwitchMode.DesignSystem,
      SwitchMode.Data
    ]);
  });

  it('gives every icon an accessible name', () => {
    rail(SwitchMode.Design);

    buttons().forEach((b) => expect(b.getAttribute('aria-label')).toBeTruthy());
  });

  it.each(SWITCH_SHOWN)('lights only %s when it is on', (mode) => {
    rail(mode);

    expect(lit()).toEqual([mode]);
  });

  it('asks for the mode that was clicked', () => {
    const onmode = vi.fn();
    rail(SwitchMode.Design, onmode);

    (document.querySelector('[data-testid="design-system-mode"]') as HTMLButtonElement).click();

    expect(onmode).toHaveBeenCalledWith(SwitchMode.DesignSystem);
  });

  it('opens Data from its database icon', () => {
    const onmode = vi.fn();
    rail(SwitchMode.Design, onmode);

    const button = document.querySelector('[data-testid="data-mode"]') as HTMLButtonElement;
    button.click();

    expect(button.getAttribute('aria-label')).toBe('Data');
    expect(button.querySelector('svg.lucide-database')).not.toBeNull();
    expect(onmode).toHaveBeenCalledWith(SwitchMode.Data);
  });

  it('shows a tooltip with the name and shortcut on hover', async () => {
    rail(SwitchMode.Design);

    const anchor = document.querySelector('[data-testid="flows-mode"]')!.parentElement!;
    const move = new MouseEvent('pointermove', { bubbles: true });
    Object.defineProperty(move, 'pointerType', { value: 'mouse' });
    anchor.dispatchEvent(move);

    await vi.waitFor(() => expect(document.querySelector('[data-testid="rail-tip"]')?.textContent).toContain('Flows'));
    expect(document.querySelector('[data-testid="rail-tip"]')?.textContent).toContain('G');
  });

  it('puts the top slot above the mode icons', () => {
    mounted = mount(ModeRail, { target: document.body, props: { mode: SwitchMode.Design, onmode: () => undefined, top: createRawSnippet(() => ({ render: () => '<button data-testid="logo">logo</button>' })) } });
    flushSync();

    const logo = document.querySelector('[data-testid="logo"]')!;
    const modes = document.querySelector('[data-testid="editor-modes"]')!;
    expect(logo.compareDocumentPosition(modes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides the modes but keeps the bottom slot when modes are off', () => {
    rail(SwitchMode.Design, () => undefined, false);

    expect(buttons()).toEqual([]);
    expect(document.querySelector('[data-testid="rail-bottom"]')).not.toBeNull();
  });
});

describe('pinned entries', () => {
  const launch: NavPin = { target: { kind: NavTargetKind.View, id: 'launch' }, label: 'Launch', icon: NavIcon.Chart };
  const posts: NavPin = { target: { kind: NavTargetKind.Table, id: 'posts' }, label: 'Posts', icon: NavIcon.Table };

  const withPins = (props: Record<string, unknown>) => {
    mounted = mount(ModeRail, { target: document.body, props: { mode: SwitchMode.Design, onmode: () => undefined, pins: [launch, posts], ...props } });
    flushSync();
  };

  it('shows one button per pin and opens its target on click', () => {
    const onpin = vi.fn();
    withPins({ onpin });

    (document.querySelector('[data-testid="pin-view-launch"]') as HTMLButtonElement).click();

    expect(document.querySelectorAll('[data-testid="rail-pins"] button')).toHaveLength(2);
    expect(onpin).toHaveBeenCalledWith(launch.target);
  });

  it('shows nothing when there are no pins', () => {
    withPins({ pins: [] });

    expect(document.querySelector('[data-testid="rail-pins"]')).toBeNull();
  });

  it('unpins on right click', () => {
    const onunpin = vi.fn();
    withPins({ onunpin });

    document.querySelector('[data-testid="pin-table-posts"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));

    expect(onunpin).toHaveBeenCalledWith(posts.target);
  });

  it('reports a drag of one pin onto another', () => {
    const onpinmove = vi.fn();
    withPins({ onpinmove });

    document.querySelector('[data-testid="pin-table-posts"]')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
    document.querySelector('[data-testid="pin-view-launch"]')!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));

    expect(onpinmove).toHaveBeenCalledWith(posts.target, launch.target);
  });
});
