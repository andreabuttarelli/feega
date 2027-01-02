import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./host', () => ({ toHost: vi.fn(), fromHost: vi.fn() }));

import Artifacts from './Artifacts.svelte';

const pngOf = (w: number, h: number) => btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, w >> 8, w & 255, 0, 0, h >> 8, h & 255));
const picture = (key: string, w: number, h: number) => ({ key, name: `${key}.png`, mimeType: 'image/png', data: pngOf(w, h) });

let shown: ReturnType<typeof mount> | null = null;

function show(pictures: ReturnType<typeof picture>[]) {
  shown = mount(Artifacts, { target: document.body, props: { pictures, column: true, onshow: vi.fn() } });
  flushSync();

  return document.querySelector<HTMLElement>('[data-testid=chat-thumbs]')!;
}

afterEach(() => {
  shown && void unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

it('keeps one picture at its own proportions, within the largest size in a chat', () => {
  const grid = show([picture('wide', 1600, 1000)]);

  expect(grid.classList.contains('solo')).toBe(true);
  expect(grid.querySelector<HTMLElement>('.thumb')!.style.getPropertyValue('--wide')).toBe('240px');
  expect(grid.querySelector<HTMLElement>('.thumb')!.style.getPropertyValue('--ratio')).toBe('1600 / 1000');
});

it('limits the height of a tall picture', () => {
  const grid = show([picture('tall', 400, 2000)]);

  expect(grid.querySelector<HTMLElement>('.thumb')!.style.getPropertyValue('--wide')).toBe('40px');
  expect(grid.style.getPropertyValue('--max-h')).toBe('200px');
});

it('keeps a small picture at its own width', () => {
  expect(show([picture('icon', 160, 120)]).querySelector<HTMLElement>('.thumb')!.style.getPropertyValue('--wide')).toBe('160px');
});

it('lays several pictures out as a grid', () => {
  const grid = show([picture('a', 1600, 1000), picture('b', 780, 1600)]);

  expect(grid.classList.contains('solo')).toBe(false);
  expect(grid.querySelector<HTMLElement>('.thumb')!.style.getPropertyValue('--wide')).toBe('');
});

it('opens the full screen viewer on a click', () => {
  show([picture('wide', 1600, 1000)]).querySelector<HTMLButtonElement>('[data-testid=chat-thumb]')!.click();
  flushSync();

  expect(document.querySelector('dialog[data-testid=chat-viewer]')).not.toBeNull();
});
