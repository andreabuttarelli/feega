import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GET as robots } from '../../routes/robots.txt/+server';
import { GET as pdf } from '../../routes/pitch/pdf/+server';
import vercel from '../../../vercel.json';
import { llmsFullTxt, llmsTxt } from '../site/llms';
import { SITE_PATHS } from '../site/paths';
import { robotsFor } from '../site/seo';
import { allSitemapsXml, sitemapIndexXml } from '../site/sitemap';
import { PITCH_PATH, PITCH_PDF_PATH, PITCH_PDF_STATIC, PITCH_PRIVATE_PATHS, PITCH_SLIDE_IDS, Swipe, clampSlide, fitScale, hashOfSlide, isPitchPath, Layout, layoutOf, slideFromHash, swipeOf } from './pitch';
import { PITCH_SLIDES } from './slides';

const SLIDE_COUNT = 32;

describe('pitch slides', () => {
  it('holds the 32 slides of the deck', () => {
    expect(PITCH_SLIDE_IDS).toHaveLength(SLIDE_COUNT);
    expect(PITCH_SLIDES).toHaveLength(SLIDE_COUNT);
  });

  it.each(PITCH_SLIDE_IDS.map((id, i) => [id, PITCH_SLIDES[i]]))('%s is one section with no Slides-type leftovers', (_, html) => {
    expect(html.trim().startsWith('<section')).toBe(true);
    expect(html).not.toMatch(/<aside|<x-icon|<x-shape|fade-up|\/_blob\//);
  });

  it('every image it points at is served', () => {
    const srcs = PITCH_SLIDES.flatMap((h) => [...h.matchAll(/src="(\/pitch\/[^"]+)"/g)].map((m) => m[1]));
    expect(srcs.length).toBeGreaterThan(0);
    for (const src of srcs) {
      expect(existsSync(resolve('static', src.slice(1)))).toBe(true);
    }
  });
});

describe('pitch viewer math', () => {
  it('reads the slide from the hash, one based, clamped', () => {
    expect(slideFromHash('#5', SLIDE_COUNT)).toBe(4);
    expect(slideFromHash('', SLIDE_COUNT)).toBe(0);
    expect(slideFromHash('#abc', SLIDE_COUNT)).toBe(0);
    expect(slideFromHash('#99', SLIDE_COUNT)).toBe(SLIDE_COUNT - 1);
    expect(slideFromHash('#0', SLIDE_COUNT)).toBe(0);
  });

  it('writes the hash back one based', () => {
    expect(hashOfSlide(4)).toBe('#5');
  });

  it('clamps moves at both ends', () => {
    expect(clampSlide(-1, SLIDE_COUNT)).toBe(0);
    expect(clampSlide(40, SLIDE_COUNT)).toBe(SLIDE_COUNT - 1);
  });

  it('fits the 16:9 slide in the viewport', () => {
    expect(fitScale(1440, 900)).toBe(0.75);
    expect(fitScale(390, 844)).toBe(390 / 1920);
  });

  it('reads a horizontal swipe, ignores short and vertical ones', () => {
    expect(swipeOf(-120, 10)).toBe(Swipe.Next);
    expect(swipeOf(120, 10)).toBe(Swipe.Prev);
    expect(swipeOf(20, 0)).toBe(Swipe.None);
    expect(swipeOf(-80, 200)).toBe(Swipe.None);
  });
});

describe('pitch layout', () => {
  it('reflows on narrow or portrait screens, scales on landscape desktop', () => {
    expect(layoutOf(390, 844)).toBe(Layout.Reflow);
    expect(layoutOf(768, 1024)).toBe(Layout.Reflow);
    expect(layoutOf(800, 500)).toBe(Layout.Reflow);
    expect(layoutOf(1440, 900)).toBe(Layout.Scaled);
    expect(layoutOf(1024, 768)).toBe(Layout.Scaled);
  });
});

describe('pitch is not public SEO', () => {
  it.each(PITCH_PRIVATE_PATHS)('%s is noindex, nofollow', (path) => {
    expect(robotsFor(path)).toBe('noindex, nofollow');
  });

  it('is in no registry or index', async () => {
    expect(SITE_PATHS.some(isPitchPath)).toBe(false);
    expect(llmsTxt()).not.toContain(PITCH_PATH);
    expect(llmsFullTxt()).not.toContain(PITCH_PATH);
    expect(sitemapIndexXml()).not.toContain(PITCH_PATH);
    expect(allSitemapsXml()).not.toContain(PITCH_PATH);
    expect(await robots().text()).toContain(`Disallow: ${PITCH_PATH}`);
  });

  it('sends X-Robots-Tag on every pitch path', () => {
    const rule = vercel.headers.find((h) => h.source === '/pitch(/.*)?');
    expect(rule?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
  });
});

describe('pitch pdf', () => {
  const file = readFileSync(resolve(PITCH_PDF_STATIC));

  it('has one page per slide', () => {
    const pages = file.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? [];
    expect(pages).toHaveLength(SLIDE_COUNT);
  });

  it('downloads as feega-pitch.pdf', async () => {
    const res = await pdf();
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="feega-pitch.pdf"');
    expect(Buffer.from(await res.arrayBuffer()).equals(file)).toBe(true);
    expect(vercel.headers.some((h) => h.source === PITCH_PDF_PATH && h.headers.some((x) => x.key === 'Content-Disposition'))).toBe(true);
  });
});
