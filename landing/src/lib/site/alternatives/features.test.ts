import { describe, expect, it } from 'vitest';
import { ALTERNATIVES, alternativePath } from '.';
import type { Article } from './alternative';
import { llmsTxt } from '../llms';
import { SITE_PATHS } from '../paths';
import { sitemapXml } from '../sitemap';
import { FEATURE_ARTICLES, FEATURES_CHECKED } from './features';

const SLUGS = Object.keys(FEATURE_ARTICLES);
const MIN_WORDS = 1000;
const TITLE_RANGE = [50, 60] as const;
const DESCRIPTION_RANGE = [120, 155] as const;
const MAX_DASHES = 3;
const BANNED = [/\bit(?:’|')?s not\b/i, /game[- ]changer/i, /seamless/i, /revolution/i, /\bunlock/i, /\bpowerful\b/i, /;/];

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ');

function text(a: Article): string {
  const r = a.rich;

  return [
    a.heading,
    a.lead,
    r?.verdict ?? '',
    strip(r?.snapshot ?? ''),
    ...(r?.highlights.flatMap((h) => h.paragraphs) ?? []),
    ...(r?.cost.paragraphs ?? []),
    ...(r?.steps.flatMap((s) => [s.title, s.text]) ?? []),
    r?.closing ?? '',
    ...(r?.takeaways ?? []),
    ...(r?.tables ?? []).flatMap((tb) => [...tb.rows.flat().map(strip), tb.callout?.text ?? '']),
    ...a.pickThem.points,
    ...a.pickFeega,
    ...a.sections.flatMap((s) => [strip(s.html), s.callout?.text ?? '']),
    ...a.mistakes.flatMap((m) => [m.q, m.a]),
    ...a.questions.flatMap((q) => [q.q, q.a])
  ].join(' ');
}

const words = (value: string) => value.split(/\s+/).filter((w) => /\w/.test(w)).length;

describe('the feature comparison pages', () => {
  it('holds the three comparisons', () => {
    expect(SLUGS).toEqual(['tinacms', 'decap-cms', 'ngrok-and-vs-code-live-share']);
  });

  it.each(SLUGS)('%s is routed, dated and in the sitemap and llms.txt', (slug) => {
    expect(ALTERNATIVES[slug].checked).toBe(FEATURES_CHECKED);
    expect(SITE_PATHS).toContain(alternativePath(slug));
    expect(sitemapXml('alternatives')).toContain(`${alternativePath(slug)}</loc><lastmod>${FEATURES_CHECKED}</lastmod>`);
    expect(llmsTxt()).toContain(alternativePath(slug));
  });

  it.each(SLUGS)('%s has a 50 to 60 character title and a 120 to 155 character description', (slug) => {
    const { title, description } = ALTERNATIVES[slug];
    expect(title.length).toBeGreaterThanOrEqual(TITLE_RANGE[0]);
    expect(title.length).toBeLessThanOrEqual(TITLE_RANGE[1]);
    expect(description.length).toBeGreaterThanOrEqual(DESCRIPTION_RANGE[0]);
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_RANGE[1]);
  });

  it.each(SLUGS)('%s has at least 1000 words', (slug) => {
    expect(words(text(ALTERNATIVES[slug]))).toBeGreaterThanOrEqual(MIN_WORDS);
  });

  it.each(SLUGS)('%s reads like a person wrote it', (slug) => {
    const body = text(ALTERNATIVES[slug]);
    for (const pattern of BANNED) {
      expect(body).not.toMatch(pattern);
    }
    expect((body.match(/—/g) ?? []).length).toBeLessThanOrEqual(MAX_DASHES);
  });

  it.each(SLUGS)('%s links only to pages that exist, and to the feature pages', (slug) => {
    const html = ALTERNATIVES[slug].sections.map((s) => s.html).join(' ');
    const links = [...html.matchAll(/href="(\/[^"#]*)"/g)].map((m) => m[1]);
    for (const link of links) {
      expect(SITE_PATHS).toContain(link);
    }
    expect(links.some((l) => l.startsWith('/features'))).toBe(true);
    expect(links).toContain('/pricing');
  });

  it.each(SLUGS)('%s cites at least five sources over https', (slug) => {
    const { sources } = ALTERNATIVES[slug];
    expect(sources.length).toBeGreaterThanOrEqual(5);
    for (const s of sources) {
      expect(s.href).toMatch(/^https:\/\//);
    }
  });
});
