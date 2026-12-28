import { mount, unmount, flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FACES } from '../../../packages/faces/src';
import Feego from '../../../packages/faces/src/Feego.svelte';
import FeegoMark from './FeegoMark.svelte';
import PersonaAvatar from './PersonaAvatar.svelte';

const SAMPLE_MS = 100;
const SETTLED_SAMPLES = 8;
const LOOP_MS = 120_000;

const shapesOf = (host: Element): string => [...host.querySelectorAll('rect, path:not([clip-path] path):not(clipPath path)')].map((node) => ['width', 'height', 'rx', 'd', 'stroke-width'].map((name) => node.getAttribute(name)).join()).join('|') + host.querySelectorAll('rect').length;

const settledOver = async (host: Element, ms: number): Promise<Set<string>> => {
  const settled = new Set<string>();
  let last = '';
  let same = 0;
  for (let at = 0; at < ms; at += SAMPLE_MS) {
    await vi.advanceTimersByTimeAsync(SAMPLE_MS);
    flushSync();
    const now = shapesOf(host);
    same = now === last ? same + 1 : 0;
    last = now;
    if (same >= SETTLED_SAMPLES) {
      settled.add(now);
    }
  }

  return settled;
};

const AVATARS = [
  ['a persona', PersonaAvatar, { seed: 'ada', size: 22 }],
  ['Feego in the editor', FeegoMark, { size: 96 }],
  ['Feego on the web', Feego, { size: 96 }]
] as const;

describe('every avatar', () => {
  let app: ReturnType<typeof mount> | undefined;

  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }));
  afterEach(() => {
    app && unmount(app);
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const show = (component: unknown, props: object) => {
    app = mount(component as typeof Feego, { target: document.body, props: props as { size: number } });
    flushSync();

    return document.body.querySelector('svg')!;
  };

  it.each(AVATARS)('%s loops through all the expressions', async (_, component, props) => {
    const seen = await settledOver(show(component, props), LOOP_MS);

    expect(seen.size).toBeGreaterThanOrEqual(Object.keys(FACES).length);
  }, 30_000);

  it.each(AVATARS)('%s stays still for who asked for less motion', async (_, component, props) => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));

    expect((await settledOver(show(component, props), 20_000)).size).toBe(1);
  }, 30_000);
});
