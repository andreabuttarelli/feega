import { describe, expect, it } from 'vitest';
import { BEST_HUB } from '.';
import { topicJsonLd } from '../structured-data';
import { topicPath, topicText, type Topic } from './topic';
import { BEST_CHECKED } from './best/shared';

const pages = Object.entries(BEST_HUB.topics).map(([slug, t]) => [topicPath(BEST_HUB, slug), t] as [string, Topic]);
const SHINGLE = 6;
const MAX_OVERLAP = 0.35;
const MIN_ALTERNATIVES = 4;
const MAX_ALTERNATIVES = 6;
const LABELS = ['Type.', 'Starts at.', 'Here.', 'Best for.', 'Drawback.'];

const shingles = (text: string) => {
  const w = text.toLowerCase().replace(/<[^>]+>/g, ' ').match(/[\p{L}\p{N}'-]+/gu) ?? [];
  return new Set(Array.from({ length: Math.max(w.length - SHINGLE + 1, 0) }, (_, i) => w.slice(i, i + SHINGLE).join(' ')));
};

describe('best CMS pages', () => {
  it('cover the four frameworks Feega reads content for', () => {
    expect(pages.map(([p]) => p)).toEqual(['/best/cms-for-astro', '/best/cms-for-nextjs', '/best/cms-for-sveltekit', '/best/cms-for-nuxt']);
  });

  it.each(pages)('%s ranks Feega with four to six others, in the same order as its sections', (_, t) => {
    expect(t.ranking).toContain('Feega');
    expect((t.ranking ?? []).length - 1).toBeGreaterThanOrEqual(MIN_ALTERNATIVES);
    expect((t.ranking ?? []).length - 1).toBeLessThanOrEqual(MAX_ALTERNATIVES);
    const headings = t.sections.map((s) => s.heading);
    const positions = (t.ranking ?? []).map((name) => headings.findIndex((h) => h.startsWith(name)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it.each(pages)('%s gives every tool a type, price, support, best use and drawback', (_, t) => {
    const entries = t.sections.filter((s) => (t.ranking ?? []).some((n) => s.heading.startsWith(n)));
    expect(entries).toHaveLength((t.ranking ?? []).length);
    for (const e of entries) {
      for (const label of LABELS) {
        expect(e.html).toContain(`<strong>${label}</strong>`);
      }
      expect(e.html).toContain('Sources:');
    }
  });

  it.each(pages)('%s states its ranking rule and carries a comparison table', (_, t) => {
    expect(t.sections[0].heading).toBe('How we ranked them');
    expect(t.sections[0].html).toContain('We make Feega');
    expect(t.sections[1].html).toContain('<table>');
  });

  it.each(pages)('%s is dated and declares an ItemList and a FAQ', (_, t) => {
    expect(t.checked).toBe(BEST_CHECKED);
    expect(t.howChecked).toContain('12 December 2026');
    const ld = topicJsonLd(t, '/best/x');
    expect(ld).toContain('"@type":"ItemList"');
    expect(ld).toContain('"@type":"FAQPage"');
    expect(ld).toContain(`"numberOfItems":${t.ranking?.length}`);
  });

  it('does not repeat wording between the pages', () => {
    const bags = pages.map(([, t]) => shingles(topicText(t)));
    for (const [i, a] of bags.entries()) {
      for (const b of bags.slice(i + 1)) {
        const shared = [...a].filter((x) => b.has(x)).length;
        expect(shared / Math.min(a.size, b.size)).toBeLessThan(MAX_OVERLAP);
      }
    }
  });
});
