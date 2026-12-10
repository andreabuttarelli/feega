import { describe, expect, it } from 'vitest';
import { ALTERNATIVES, alternativePath } from '../alternatives';
import { llmsFullTxt, llmsTxt } from '../llms';
import { SITE_PATHS } from '../paths';
import { allSitemapsXml } from '../sitemap';
import { SITE_URL } from '../links';
import { ALT_LANDINGS, landingFor, wordsOf } from './index';
import { Agent, Tool } from './variant';

const MAX_META_TITLE = 60;
const MAX_META_DESCRIPTION = 155;
const MIN_UNIQUE_WORDS = 250;
const FAQ_RANGE = { min: 4, max: 6 };
const MIN_STRIP_ROWS = 4;

const unique = (values: readonly string[]) => new Set(values).size === values.length;

describe('variant table', () => {
  it('holds the six agent and tool pairs', () => {
    const pairs = ALT_LANDINGS.map((v) => `${v.tool}/${v.agent}`).sort();
    const expected = [Tool.Lovable, Tool.Framer].flatMap((t) => [Agent.ClaudeCode, Agent.Codex, Agent.Cursor].map((a) => `${t}/${a}`)).sort();
    expect(pairs).toEqual(expected);
  });

  it('never repeats a slug, title, headline, subhead or meta', () => {
    expect(unique(ALT_LANDINGS.map((v) => v.slug))).toBe(true);
    expect(unique(ALT_LANDINGS.map((v) => v.title))).toBe(true);
    expect(unique(ALT_LANDINGS.map((v) => v.h1))).toBe(true);
    expect(unique(ALT_LANDINGS.map((v) => v.subhead))).toBe(true);
    expect(unique(ALT_LANDINGS.map((v) => v.meta.title))).toBe(true);
    expect(unique(ALT_LANDINGS.map((v) => v.meta.description))).toBe(true);
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s fits the meta limits', (_, v) => {
    expect(v.meta.title.length).toBeLessThanOrEqual(MAX_META_TITLE);
    expect(v.meta.description.length).toBeLessThanOrEqual(MAX_META_DESCRIPTION);
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s names its tool and agent in the title', (_, v) => {
    expect(v.title).toContain(v.tool);
    expect(v.title).toContain(v.agent);
    expect(v.slug).toBe(`${v.tool.toLowerCase()}-alternative-for-${v.agent.toLowerCase().replace(' ', '-')}`);
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s has a FAQ of four to six and a full strip', (_, v) => {
    expect(v.faq.length).toBeGreaterThanOrEqual(FAQ_RANGE.min);
    expect(v.faq.length).toBeLessThanOrEqual(FAQ_RANGE.max);
    expect(v.strip.length).toBeGreaterThanOrEqual(MIN_STRIP_ROWS);
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s has at least 250 words of its own', (_, v) => {
    expect(wordsOf(v)).toBeGreaterThanOrEqual(MIN_UNIQUE_WORDS);
  });

  it('dates every price it quotes', () => {
    for (const v of ALT_LANDINGS.filter((x) => x.strip.some((r) => r.tool.includes('$')))) {
      expect(v.strip.some((r) => r.tool.includes('checked 22 November 2026'))).toBe(true);
    }
  });
});

describe('cross links', () => {
  it.each(ALT_LANDINGS.map((v) => [v.slug] as const))('%s pairs with the article of the same slug', (slug) => {
    expect(Object.hasOwn(ALTERNATIVES, slug)).toBe(true);
    expect(landingFor(slug)?.slug).toBe(slug);
  });

  it('knows no landing for the other articles', () => {
    expect(landingFor('lovable')).toBeUndefined();
  });
});

describe('merged into the alternatives articles', () => {
  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s keeps every FAQ question on the article', (slug, v) => {
    const asked = ALTERNATIVES[slug].questions.map((q) => q.q);
    for (const faq of v.faq) {
      expect(asked).toContain(faq.q);
    }
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s keeps its differentiators as a section', (slug, v) => {
    const html = ALTERNATIVES[slug].sections.map((s) => s.html).join(' ');
    for (const d of v.differentiators) {
      expect(html).toContain(d.heading);
    }
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s has no second page at the root', (slug) => {
    const root = `/${slug}`;
    expect(SITE_PATHS).not.toContain(root);
    expect(allSitemapsXml()).not.toContain(`<loc>${SITE_URL}${root}</loc>`);
    expect(llmsTxt()).not.toContain(`${SITE_URL}${root})`);
    expect(llmsFullTxt()).not.toContain(`${SITE_URL}${root})`);
  });

  it.each(ALT_LANDINGS.map((v) => [v.slug, v] as const))('%s is listed once under alternatives', (slug) => {
    expect(SITE_PATHS).toContain(alternativePath(slug));
    expect(allSitemapsXml().split(`<loc>${SITE_URL}${alternativePath(slug)}</loc>`)).toHaveLength(2);
  });
});
