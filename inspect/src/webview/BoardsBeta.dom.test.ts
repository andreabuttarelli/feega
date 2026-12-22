import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import BoardsBeta from './BoardsBeta.svelte';
import { BOARDS_BETA_NOTE } from './boards-beta';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

it('the beta tag says Beta and explains it on hover', () => {
  mounted = mount(BoardsBeta, { target: document.body });
  flushSync();
  const tag = document.querySelector('[data-testid="boards-beta"]') as HTMLElement;

  expect(tag.textContent).toBe('Beta');
  expect(tag.title).toBe(BOARDS_BETA_NOTE);
});
