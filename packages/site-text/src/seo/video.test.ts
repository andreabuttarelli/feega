import { describe, expect, it } from 'vitest';
import { astroPropsWriter } from './astro-props';
import { htmlWriter, svelteWriter } from './dialects';
import { SeoKey, State } from './model';
import { nextAppWriter } from './next-app';
import { nuxtWriter } from './nuxt';

const VIDEO = SeoKey.Video;

describe('the social video', () => {
  describe('in an html head', () => {
    const page = '<html>\n  <head>\n    <title>A</title>\n    <meta property="og:video" content="/a.mp4">\n  </head>\n</html>\n';

    it('is read from og:video', () => {
      expect(htmlWriter.read(page)[VIDEO]).toEqual({ value: '/a.mp4', state: State.Literal });
    });

    it('is rewritten in place', () => {
      expect(htmlWriter.write(page, { [VIDEO]: '/b.mp4' })).toEqual({ ok: true, text: page.replace('/a.mp4', '/b.mp4') });
    });

    it('is added before the closing head', () => {
      const bare = page.replace(/    <meta property="og:video"[^\n]*\n/, '');

      expect(htmlWriter.write(bare, { [VIDEO]: '/a.mp4' })).toEqual({ ok: true, text: page });
    });

    it('is removed when cleared', () => {
      const out = htmlWriter.write(page, { [VIDEO]: '' });

      expect(out).toEqual({ ok: true, text: page.replace(/    <meta property="og:video"[^\n]*\n/, '') });
    });
  });

  describe('in a sveltekit page', () => {
    const page = '<svelte:head>\n  <title>A</title>\n</svelte:head>\n';

    it('is written as an og:video tag', () => {
      expect(svelteWriter.write(page, { [VIDEO]: '/a.mp4' })).toEqual({ ok: true, text: '<svelte:head>\n  <title>A</title>\n  <meta property="og:video" content="/a.mp4" />\n</svelte:head>\n' });
    });
  });

  describe('in next metadata', () => {
    const page = `export const metadata = {\n  title: 'A',\n  openGraph: {\n    videos: ['/a.mp4']\n  }\n};\n`;

    it('is read from openGraph.videos, as a string or an object', () => {
      expect(nextAppWriter.read(page)[VIDEO]).toEqual({ value: '/a.mp4', state: State.Literal });
      expect(nextAppWriter.read(page.replace(`'/a.mp4'`, `{ url: '/a.mp4', width: 1280 }`))[VIDEO].value).toBe('/a.mp4');
    });

    it('is rewritten in place', () => {
      expect(nextAppWriter.write(page, { [VIDEO]: '/b.mp4' })).toEqual({ ok: true, text: page.replace('/a.mp4', '/b.mp4') });
    });

    it('is added under openGraph', () => {
      const out = nextAppWriter.write(`export const metadata = {\n  title: 'A'\n};\n`, { [VIDEO]: '/a.mp4' });

      expect(out).toMatchObject({ ok: true, text: expect.stringContaining(`openGraph: { videos: ['/a.mp4'] }`) });
    });

    it('is dropped when cleared', () => {
      const out = nextAppWriter.write(page, { [VIDEO]: '' });

      expect(out).toMatchObject({ ok: true, text: expect.not.stringContaining('videos') });
    });
  });

  describe('in nuxt', () => {
    const page = `<script setup>\nuseSeoMeta({\n  title: 'A',\n  ogVideo: '/a.mp4'\n});\n</script>\n`;

    it('is read from ogVideo', () => {
      expect(nuxtWriter.read(page)[VIDEO]).toEqual({ value: '/a.mp4', state: State.Literal });
    });

    it('is rewritten in place', () => {
      expect(nuxtWriter.write(page, { [VIDEO]: '/b.mp4' })).toEqual({ ok: true, text: page.replace('/a.mp4', '/b.mp4') });
    });

    it('is added to useSeoMeta', () => {
      const out = nuxtWriter.write(page.replace(`,\n  ogVideo: '/a.mp4'`, ''), { [VIDEO]: '/a.mp4' });

      expect(out).toEqual({ ok: true, text: page });
    });
  });

  describe('in astro layout props', () => {
    const page = `---\nimport L from './L.astro';\n---\n\n<L title="A" ogVideo="/a.mp4">\n</L>\n`;

    it('is read from ogVideo', () => {
      expect(astroPropsWriter.read(page)[VIDEO]).toEqual({ value: '/a.mp4', state: State.Literal });
    });

    it('is rewritten in place', () => {
      expect(astroPropsWriter.write(page, { [VIDEO]: '/b.mp4' })).toEqual({ ok: true, text: page.replace('/a.mp4', '/b.mp4') });
    });
  });
});
