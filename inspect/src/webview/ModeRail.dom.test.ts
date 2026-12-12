import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ModeRail from './ModeRail.svelte';
import { SWITCH_SHOWN, SwitchMode } from './editor-mode';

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

  it('has a Personas icon', () => {
    rail(SwitchMode.Design);

    expect(document.querySelector('[data-testid="personas-mode"]')).not.toBeNull();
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

    (document.querySelector('[data-testid="agents-mode"]') as HTMLButtonElement).click();

    expect(onmode).toHaveBeenCalledWith(SwitchMode.Agents);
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

  it('shows a badge on an entry that has one', () => {
    mounted = mount(ModeRail, { target: document.body, props: { mode: SwitchMode.Design, onmode: () => undefined, badges: { [SwitchMode.Changes]: '3' } } });
    flushSync();

    expect(document.querySelector('[data-testid="changes-badge"]')?.textContent).toBe('3');
    expect(document.querySelector('[data-testid="seo-badge"]')).toBeNull();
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
