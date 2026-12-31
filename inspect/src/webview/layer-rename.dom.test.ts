import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import type { LayerNode } from '../messages';
import LayersTree from './LayersTree.svelte';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const heading: LayerNode = { name: 'Welcome', tag: 'h1', display: 'block', direction: 'row', position: 'static', source: { file: 'index.html', line: 4, col: 5 }, component: false, count: 1, instance: 0, children: [] };

it('types a new layer name in the field, never on the row that deletes the element', () => {
  const ondelete = vi.fn();
  const onname = vi.fn();
  const noop = () => undefined;
  const props = { nodes: [heading], picked: null, selected: new Set<string>(), open: {}, onselect: noop, onhover: noop, onopen: noop, onmove: noop, onusage: noop, onadd: noop, onfocus: noop, oncontext: noop, ontoggle: noop, hidden: new Set<string>(), locked: new Set<string>(), dragging: { source: null, name: '', component: false, parentFile: null, hint: null }, ondelete, onname };
  const tree = mount(LayersTree, { target: document.body, props });
  const row = document.querySelector<HTMLElement>('[data-layer]')!;
  row.focus();
  row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  flushSync();

  const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  press('Backspace');
  (document.querySelector('[data-testid=frame-rename]') as HTMLInputElement).value = 'Headline';
  press('Enter');

  expect(ondelete).not.toHaveBeenCalled();
  expect(onname).toHaveBeenCalledWith(heading.source, 'Headline');
  expect(document.activeElement).toBe(row);
  unmount(tree);
});
