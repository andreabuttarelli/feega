import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { AVATAR_PALETTE } from './pixel-avatar';
import PixelAvatar from './PixelAvatar.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const draw = (props: { seed: string; size?: number }) => {
  mounted = mount(PixelAvatar, { target: document.body, props });
  flushSync();

  return document.querySelector('svg') as SVGElement;
};

describe('persona avatar', () => {
  it('draws the same pixels for the same seed', () => {
    const first = draw({ seed: 'mia' }).innerHTML;
    unmount(mounted!);
    document.body.innerHTML = '';

    expect(draw({ seed: 'mia' }).innerHTML).toBe(first);
  });

  it('draws crisp rects in palette colours only', () => {
    const svg = draw({ seed: 'omar' });
    const fills = [...svg.querySelectorAll('rect')].map((rect) => rect.getAttribute('fill')!.toLowerCase());

    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(fills.length).toBe(64);
    fills.forEach((fill) => expect(AVATAR_PALETTE.map((c) => c.toLowerCase())).toContain(fill));
  });

  it('takes its size from the prop', () => {
    const svg = draw({ seed: 'mia', size: 40 });

    expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['40', '40']);
  });
});

describe('persona avatar', () => {
  it('is the pixel avatar of the seed', async () => {
    const { default: PersonaAvatar } = await import('./PersonaAvatar.svelte');
    mounted = mount(PersonaAvatar, { target: document.body, props: { seed: 'mia', size: 30 } });
    flushSync();

    expect(document.querySelector('[data-testid=pixel-avatar]')?.getAttribute('data-seed')).toBe('mia');
  });
});
