import { flushSync, mount, unmount } from 'svelte';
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

  it('leaves Personas out until it is released', () => {
    rail(SwitchMode.Design);

    expect(document.querySelector('[data-testid="personas-mode"]')).toBeNull();
  });

  it('gives every icon a tooltip and an accessible name', () => {
    rail(SwitchMode.Design);

    buttons().forEach((b) => {
      expect(b.getAttribute('title')).toBeTruthy();
      expect(b.getAttribute('aria-label')).toBeTruthy();
    });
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

  it('hides the modes but keeps the bottom slot when modes are off', () => {
    rail(SwitchMode.Design, () => undefined, false);

    expect(buttons()).toEqual([]);
    expect(document.querySelector('[data-testid="rail-bottom"]')).not.toBeNull();
  });
});
