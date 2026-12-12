import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import EditorModes from './EditorModes.svelte';
import { SwitchMode } from './editor-mode';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const lit = (mode: SwitchMode) => {
  mounted = mount(EditorModes, { target: document.body, props: { mode, onmode: () => undefined } });
  flushSync();
  const on = [...document.querySelectorAll('[data-testid="editor-modes"] button')].filter((b) => b.classList.contains('on') || b.getAttribute('aria-checked') === 'true');
  unmount(mounted);
  mounted = null;

  return on.map((b) => b.getAttribute('data-mode'));
};

describe('the Design | Flows | CMS switch', () => {
  it('lights the mode that is on', () => {
    expect(lit(SwitchMode.Cms)).toEqual(['cms']);
    expect(lit(SwitchMode.Design)).toEqual(['design']);
  });

  it('lights Flows while Flows is on', () => {
    expect(lit(SwitchMode.Flows)).toEqual(['flows']);
  });
});
