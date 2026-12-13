import { describe, expect, it } from 'vitest';
import { Framework, Origin, SeoKey, type Seo } from '@feega/site-text/seo/index';
import type { LayerNode } from './messages';
import { Check, Fix, Severity, auditedPaths, findingsOf, h1Of, worstSeverity, type Facts } from './audit';

const field = (key: SeoKey, value: string, origin = Origin.Page) => ({ key, value, origin, file: 'src/routes/+page.svelte', note: '' });

const seoWith = (overrides: Partial<Record<SeoKey, string>> = {}): Seo => ({
  framework: Framework.SvelteKit,
  file: 'src/routes/+page.svelte',
  fields: [
    field(SeoKey.Title, overrides.title ?? 'Home'),
    field(SeoKey.Description, overrides.description ?? 'A page'),
    field(SeoKey.Image, overrides.image ?? '/og.png'),
    field(SeoKey.Video, overrides.video ?? '/og.mp4')
  ]
});

const COMPLETE_PATHS = ['AGENTS.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md', 'static/llms.txt', 'static/robots.txt', 'src/routes/sitemap.xml/+server.ts'];

const facts = (overrides: Partial<Facts> = {}): Facts => ({ seo: seoWith(), h1: 1, paths: COMPLETE_PATHS, ...overrides });

const checksOf = (given: Facts) => findingsOf(given).map((finding) => finding.check);

describe('page checks', () => {
  it('finds nothing on a complete page and project', () => {
    expect(findingsOf(facts())).toEqual([]);
  });

  it('reports a missing title as an error fixed in SEO', () => {
    expect(findingsOf(facts({ seo: seoWith({ title: '' }) }))).toEqual([expect.objectContaining({ check: Check.Title, severity: Severity.Error, fix: Fix.Seo })]);
  });

  it('treats an absent origin as missing even with a value', () => {
    const seo = seoWith();
    seo.fields[1] = field(SeoKey.Description, 'x', Origin.Absent);

    expect(checksOf(facts({ seo }))).toEqual([Check.Description]);
  });

  it('accepts a value inherited from a layout', () => {
    const seo = seoWith();
    seo.fields[0] = field(SeoKey.Title, 'Site', Origin.Inherited);

    expect(findingsOf(facts({ seo }))).toEqual([]);
  });

  it('warns on a long title and description', () => {
    expect(checksOf(facts({ seo: seoWith({ title: 'x'.repeat(61), description: 'y'.repeat(161) }) }))).toEqual([Check.TitleLong, Check.DescriptionLong]);
  });

  it('warns on a missing share image and suggests a share video', () => {
    expect(findingsOf(facts({ seo: seoWith({ image: '', video: '' }) })).map(({ check, severity }) => [check, severity])).toEqual([
      [Check.Image, Severity.Warning],
      [Check.Video, Severity.Suggestion]
    ]);
  });

  it.each([
    [0, Check.H1Missing, Severity.Error],
    [2, Check.H1Many, Severity.Warning]
  ])('checks %i h1 headings', (h1, check, severity) => {
    expect(findingsOf(facts({ h1 }))).toEqual([expect.objectContaining({ check, severity })]);
  });

  it('skips page checks it has no facts for', () => {
    expect(findingsOf(facts({ seo: null, h1: null }))).toEqual([]);
  });

  it('suggests the project files that are missing', () => {
    expect(checksOf(facts({ paths: [] }))).toEqual([Check.AgentsMd, Check.DesignMd, Check.LessonsMd, Check.ContextMd, Check.LlmsTxt, Check.Robots, Check.Sitemap]);
  });

  it('accepts CLAUDE.md for agent instructions and public/ for web files', () => {
    expect(findingsOf(facts({ paths: ['CLAUDE.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md', 'public/llms.txt', 'public/robots.txt', 'public/sitemap.xml'] }))).toEqual([]);
  });

  it('orders errors before warnings before suggestions', () => {
    const severities = findingsOf({ seo: seoWith({ title: '', image: '' }), h1: 0, paths: [] }).map((finding) => finding.severity);

    expect(severities).toEqual([...severities].sort((a, b) => Object.values(Severity).indexOf(a) - Object.values(Severity).indexOf(b)));
  });

  it('keeps only the paths the checks read', () => {
    expect(auditedPaths(['src/app.ts', 'DESIGN.md', 'docs/DESIGN.md', 'public/robots.txt'])).toEqual(['DESIGN.md', 'public/robots.txt']);
  });

  it('counts the h1 headings in the layer tree', () => {
    const node = (tag: string, children: LayerNode[] = []): LayerNode => ({ name: tag, tag, display: 'block', direction: 'row', position: 'static', source: null, component: false, count: 1, instance: 0, children });

    expect(h1Of([node('body', [node('h1'), node('main', [node('h1'), node('h2')])])])).toBe(2);
    expect(h1Of([])).toBeNull();
  });

  it('names the worst severity, or none when clean', () => {
    const finding = (severity: Severity) => ({ check: Check.Title, severity, label: '', fix: Fix.None });

    expect(worstSeverity([finding(Severity.Suggestion), finding(Severity.Warning)])).toBe(Severity.Warning);
    expect(worstSeverity([finding(Severity.Suggestion), finding(Severity.Error)])).toBe(Severity.Error);
    expect(worstSeverity([])).toBeNull();
  });
});

describe('style drift', () => {
  const facts = (drift: number): Facts => ({ seo: null, h1: null, paths: ['AGENTS.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md', 'static/llms.txt', 'static/robots.txt', 'static/sitemap.xml'], drift });

  it('warns with the count of unlinked colours', () => {
    expect(findingsOf(facts(12))).toEqual([{ check: Check.StyleDrift, severity: Severity.Warning, label: 'Style drift: 12 unlinked colours', fix: Fix.None }]);
  });

  it('uses the singular for one', () => {
    expect(findingsOf(facts(1))[0].label).toBe('Style drift: 1 unlinked colour');
  });

  it('passes when every colour is linked or the scan has not answered', () => {
    expect(findingsOf(facts(0))).toEqual([]);
    expect(findingsOf({ ...facts(0), drift: undefined })).toEqual([]);
  });
});

describe('text and button drift', () => {
  const base: Facts = { seo: null, h1: null, paths: ['AGENTS.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md', 'static/llms.txt', 'static/robots.txt', 'static/sitemap.xml'] };

  it('warns about text written by hand and about detached buttons', () => {
    expect(findingsOf({ ...base, textDrift: 4, detached: 1 }).map((f) => [f.check, f.label])).toEqual([[Check.TextDrift, 'Style drift: 4 text styles written by hand'], [Check.DetachedButtons, '1 button does not use the shared Button']]);
  });

  it('stays quiet when there is none', () => {
    expect(findingsOf({ ...base, textDrift: 0, detached: 0 })).toEqual([]);
  });
});
