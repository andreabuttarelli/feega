import { describe, expect, it } from 'vitest';
import { hiddenAfterToggle } from './layer-state';
import type { LayerNode } from '../messages';

const node = (display: string, line: number, children: LayerNode[] = []): LayerNode => ({ name: 'p', tag: 'p', display, direction: '', position: '', source: { file: 'a.svelte', line, col: 3 }, component: false, count: 1, instance: 0, children });

describe('hiddenAfterToggle', () => {
  it('hides again an element the page shows, even when the flag still says hidden', () => {
    expect(hiddenAfterToggle([node('block', 4)], 'a.svelte:4:3', true)).toBe(true);
  });

  it('shows an element the page hides', () => {
    expect(hiddenAfterToggle([node('none', 4)], 'a.svelte:4:3', false)).toBe(false);
  });

  it('finds the element inside the tree', () => {
    expect(hiddenAfterToggle([node('block', 1, [node('block', 4)])], 'a.svelte:4:3', true)).toBe(true);
  });

  it('follows the flag when the page does not list the element', () => {
    expect(hiddenAfterToggle([], 'a.svelte:4:3', false)).toBe(true);
  });
});
