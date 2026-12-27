import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { ScreenMode } from '@feega/figma-components/page-plan';
import type { ScreenRow } from '../host/figma-view';
import FigmaScreens from './FigmaScreens.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shot = { size: 'desktop', width: 1200, html: '<p>hi</p>', css: '' };

const screen: ScreenRow = { id: 's1', name: 'Dash', sizes: ['desktop'], mode: ScreenMode.Page, route: '/dash', saved: '/dash', clash: false, previews: [shot, shot], why: null, warnings: ['"Row" has no auto layout', '"Row" has no auto layout'] };

describe('a screen with repeated warnings and previews', () => {
  it('lists each one, since real files repeat names and sizes', () => {
    expect(() => {
      mounted = mount(FigmaScreens, { target: document.body, props: { screens: [screen], onpick: () => undefined } });
      flushSync();
    }).not.toThrow();
    expect(document.querySelectorAll('p.muted')).toHaveLength(2);
  });
});
