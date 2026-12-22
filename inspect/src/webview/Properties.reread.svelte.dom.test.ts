import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import type { Palette, Pick } from '../messages';
import Properties from './Properties.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const GRADIENT = 'linear-gradient(90deg, rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%)';
const palette: Palette = { document: [], tokens: [], fonts: [], missing: [] };

const gradient = { 'background-color': TRANSPARENT, display: 'block', 'font-size': '16px', color: TRANSPARENT, 'background-image': GRADIENT, 'background-clip': 'text' };

const pickOf = (styles: Record<string, string>): Pick => ({
  source: { file: 'src/App.svelte', line: 3, col: 1 },
  component: null,
  tag: 'h1',
  rect: { x: 0, y: 0, width: 100, height: 20 },
  styles,
  classes: '',
  rem: 16,
  viewport: 1280,
  ownText: true,
  inlineText: false,
  elements: 0,
  name: 'h1',
  parentWidth: 800,
  instances: 1,
  instanceIndex: 0,
  usage: { index: 0, count: 1 },
  classCount: 0,
  ancestors: []
});

const panel = (props: { pick: Pick; rereading: boolean }) => {
  const writes: [string, string][] = [];
  const state = $state(props);
  mounted = mount(Properties, {
    target: document.body,
    props: {
      get pick() {
        return state.pick;
      },
      get rereading() {
        return state.rereading;
      },
      palette,
      onpreview: () => undefined,
      onchange: (row: { name: string }, value: string) => void writes.push([row.name, value]),
      onsavevar: () => undefined,
      onhint: () => undefined,
      onfont: () => undefined,
      onfontreplace: () => undefined,
      onfontload: () => undefined,
      onnotice: () => undefined
    }
  });
  flushSync();

  return { writes, state };
};

const removeFill = () => (document.querySelector('[data-row="text-fill-0"] button[aria-label="Remove fill"]') as HTMLButtonElement).click();

describe('a click on the Style panel right after an edit', () => {
  it('removing a text fill while the pick is stale writes once the pick is re-read', () => {
    const { writes, state } = panel({ pick: pickOf(gradient), rereading: true });

    removeFill();
    flushSync();
    expect(writes).toEqual([]);

    state.pick = pickOf({ ...gradient, 'font-size': '18px' });
    state.rereading = false;
    flushSync();
    expect(writes.map(([row]) => row)).toEqual(['fill-image', 'text-clip']);
  });

  it('removing a text fill on a fresh pick writes at once', () => {
    const { writes } = panel({ pick: pickOf(gradient), rereading: false });

    removeFill();
    flushSync();

    expect(writes.map(([row]) => row)).toEqual(['fill-image', 'text-clip']);
  });
});
