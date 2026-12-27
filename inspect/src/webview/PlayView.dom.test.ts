import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { playBar } from './play-bar.svelte';
import { Size } from './sizes';
import { work } from './work-tabs.svelte';

const { immersive } = vi.hoisted(() => ({ immersive: vi.fn() }));
const requestFullscreen = vi.fn(() => Promise.resolve());

vi.mock('./host', async () => {
  const actual = await vi.importActual<typeof import('./host')>('./host');

  return {
    ...actual,
    desktopShell: {
      immersive,
      desk: {
        shell: 'tauri',
        state: () => Promise.resolve(null),
        onState: () => undefined,
        act: () => undefined,
        summary: () => undefined
      }
    }
  };
});

import PlayView from './PlayView.svelte';

beforeEach(() => {
  immersive.mockClear();
  requestFullscreen.mockClear();
  playBar.chat = true;
  work.wide = false;
  Element.prototype.requestFullscreen = requestFullscreen;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => null });
});

afterEach(() => {
  playBar.chat = false;
  work.wide = false;
});

test('tauri fullscreen stays full when fullscreenchange reports no DOM fullscreen element', () => {
  const view = mount(PlayView, {
    target: document.body,
    props: { src: 'http://127.0.0.1:5173/', title: 'Home', size: Size.Desktop, width: 1280, onexit: () => undefined }
  });
  flushSync();

  const root = document.querySelector<HTMLElement>('[data-testid=play-view]')!;
  document.querySelector<HTMLButtonElement>('[data-testid=play-full]')!.click();
  flushSync();

  document.dispatchEvent(new Event('fullscreenchange'));
  flushSync();

  expect(requestFullscreen).not.toHaveBeenCalled();
  expect(root.dataset.full).toBe('true');
  expect(root.style.borderRadius).toBe('');
  expect(immersive).toHaveBeenCalledWith(true);
  expect(immersive).not.toHaveBeenCalledWith(false);

  document.querySelector<HTMLButtonElement>('[data-testid=play-full-exit]')!.click();
  flushSync();

  expect(root.dataset.full).toBe('false');
  expect(immersive).toHaveBeenLastCalledWith(false);

  unmount(view);
});
