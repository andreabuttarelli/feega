import { describe, expect, it } from 'vitest';
import { FrameFlavor, flavorOfFile, mismatchOf, sourceOf, supportOf } from './frame-flavor';
import { headingOfFrameSource, sizeOfFrameSource, withFrameSize } from './frame';

const manifest = (deps: Record<string, string>, dev: Record<string, string> = {}) => JSON.stringify({ dependencies: deps, devDependencies: dev });

describe('which frames a project can have', () => {
  it('writes React frames as tsx', () => {
    expect(supportOf(manifest({ react: '19', next: '15' }))).toEqual({ ok: true, flavor: FrameFlavor.React, ext: 'tsx' });
  });

  it('writes Svelte frames as svelte, also in SvelteKit', () => {
    expect(supportOf(manifest({}, { svelte: '5', '@sveltejs/kit': '2' }))).toEqual({ ok: true, flavor: FrameFlavor.Svelte, ext: 'svelte' });
  });

  it('writes Vue frames as vue, also in Nuxt', () => {
    expect(supportOf(manifest({ nuxt: '3' }))).toEqual({ ok: true, flavor: FrameFlavor.Vue, ext: 'vue' });
    expect(supportOf(manifest({ vue: '3' })).ok).toBe(true);
  });

  it('keeps React for a folder without a manifest', () => {
    expect(supportOf(null)).toEqual({ ok: true, flavor: FrameFlavor.React, ext: 'tsx' });
  });

  it('says why another framework has no frames', () => {
    const support = supportOf(manifest({ astro: '5' }));

    expect(support.ok).toBe(false);
    expect(support.ok === false && support.reason).toContain('React, Svelte or Vue');
  });

  it('reads the flavor of a frame file', () => {
    expect(flavorOfFile('a.svelte')).toBe(FrameFlavor.Svelte);
    expect(flavorOfFile('a.vue')).toBe(FrameFlavor.Vue);
    expect(flavorOfFile('a.tsx')).toBe(FrameFlavor.React);
  });
});

describe('frame source per flavor', () => {
  it.each([FrameFlavor.React, FrameFlavor.Svelte, FrameFlavor.Vue])('%s states its size, heading and takes a new size', (flavor) => {
    const code = sourceOf(flavor, { w: 1080, h: 1350 });

    expect(sizeOfFrameSource(code)).toEqual({ w: 1080, h: 1350 });
    expect(headingOfFrameSource(code)).toBe('Headline');
    expect(sizeOfFrameSource(withFrameSize(code, { w: 1200, h: 630 }))).toEqual({ w: 1200, h: 630 });
    expect(mismatchOf(flavor, code)).toBeNull();
  });

  it('writes pixels in the unit the file already uses', () => {
    expect(withFrameSize(sourceOf(FrameFlavor.Svelte, { w: 10, h: 10 }), { w: 20, h: 30 })).toContain('width: 20px; height: 30px');
  });

  it('refuses React code in a Svelte or Vue project and says what to write', () => {
    const react = sourceOf(FrameFlavor.React, { w: 10, h: 10 });

    expect(mismatchOf(FrameFlavor.Svelte, react)).toContain('Svelte');
    expect(mismatchOf(FrameFlavor.Vue, react)).toContain('Vue');
  });

  it('refuses markup in a React project', () => {
    expect(mismatchOf(FrameFlavor.React, sourceOf(FrameFlavor.Svelte, { w: 10, h: 10 }))).toContain('React');
  });

  it('wants a template in a Vue frame', () => {
    expect(mismatchOf(FrameFlavor.Vue, '<div>x</div>')).toContain('<template>');
  });
});
