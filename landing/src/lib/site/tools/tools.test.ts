import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import IndexPage from '../../../routes/tools/+page.svelte';
import SlopPage from '../../../routes/tools/ai-slop-checker/+page.svelte';
import ReportPage from '../../../routes/tools/ai-slop-checker/report/+page.svelte';
import { desktopNav, inLibrary, LIBRARY_ITEMS } from '../library-menu';
import { PAGE_TITLES, llmsTxt } from '../llms';
import { SITE_PATHS } from '../paths';
import { robotsFor } from '../seo';
import { sitemapXml } from '../sitemap';
import { GET as robots } from '../../../routes/robots.txt/+server';
import { DESIGN_SCORE_FAQ } from './design-score';
import { DOWNLOAD_CARDS } from '../home/download-cards';
import { COMPARE_CARDS } from '../home/compare-cards';
import { toolColumns } from './index';
import { ogImageUrl, SLOP_ALL_RULES, SLOP_FAMILIES, SLOP_RULE_COUNT, reportPath, RULES_BY_GROUP, SLOP_APP_JSON_LD, SLOP_FAQ, SLOP_META, SLOP_PATH, SLOP_REPORT_PATH, TOOLS, TOOLS_META, TOOLS_PATH } from './index';
import { runCheck } from './slop/check';
import { buildPage } from './slop/page';
import { analyze } from './slop/check';
import { Outcome } from './slop/handle';
import type { ReportData } from './slop/load';
import { Group, RULES } from './slop/rules';

const SLOP_HTML = `<html><body class="text-center"><h1>Unlock Seamless Workflows</h1><p>It's not a tool. It's a system — robust and effortless.</p><p>Elevate your team today.</p></body></html>`;

const reportData = async (body = SLOP_HTML): Promise<ReportData> => {
  const report = await runCheck('https://shop.test/', {
    fetcher: async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body }),
    resolve: async () => ['93.184.216.34']
  });

  return { result: { outcome: Outcome.Report, report }, target: 'shop.test', ogImage: ogImageUrl(report.score), ogAlt: 'x' };
};

const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the tools index', () => {
  const { body, head } = render(IndexPage);

  it('lists the slop checker first, as a link to its page', () => {
    expect(TOOLS[0].path).toBe(SLOP_PATH);
    expect(body).toContain(`href="${SLOP_PATH}"`);
    expect(body).toContain('ai slop checker');
  });

  it('carries its own title and description', () => {
    expect(head).toContain(`<title>${TOOLS_META.title}</title>`);
    expect(head).toContain(TOOLS_META.description);
  });
});

describe('the slop checker page', () => {
  const { body, head } = render(SlopPage);

  it('has the form wired to the report route', () => {
    expect(body).toContain(`action="${SLOP_REPORT_PATH}"`);
    expect(body).toContain('method="get"');
    expect(body).toContain('name="url"');
  });

  it('lists every rule by name under its group', () => {
    for (const group of RULES_BY_GROUP) {
      expect(body).toContain(group.group);
      for (const rule of group.rules) {
        expect(body).toContain(rule.title);
      }
    }
  });

  it('has the requested title and a meta description under 160 characters', () => {
    expect(SLOP_META.title).toBe('AI slop checker and design score for your UI | Feega');
    expect(head).toContain(`<title>${SLOP_META.title}</title>`);
    expect(SLOP_META.description.length).toBeLessThanOrEqual(160);
  });

  it('describes a WebApplication and a FAQPage in JSON-LD', () => {
    const blocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

    expect(blocks.map((b) => b['@type'])).toEqual(['WebApplication', 'FAQPage']);
    expect(blocks[0]).toMatchObject({ name: 'AI slop checker', isAccessibleForFree: true, url: `https://www.feega.app${SLOP_PATH}` });
    expect(blocks[1].mainEntity).toHaveLength(SLOP_FAQ.length + DESIGN_SCORE_FAQ.length);
    expect(SLOP_APP_JSON_LD.url).toBe(blocks[0].url);
  });

  it('links to the download with the fix-in-code call to action', () => {
    expect(body).toContain('fix these right in your code with Feega');
    expect(body).toContain('href="/download"');
  });
});

describe('the report page', () => {
  it('shows the score dial, the findings grouped and the call to action', async () => {
    const data = await reportData();
    const { body } = render(ReportPage, { props: { data } });
    const report = (data.result as { report: { score: number; findings: { title: string }[]; groups: { group: string }[] } }).report;

    expect(body).toContain(`aria-label="ai slop score ${100 - report.score} out of 100`);
    expect(report.findings.length).toBeGreaterThanOrEqual(2);
    for (const finding of report.findings) {
      expect(body).toContain(finding.title);
    }
    expect(body).toContain('fix these right in your code with Feega');
    expect(body).toContain('copy share link');
    expect(report.groups.map((g) => g.group)).toContain(Group.Copy);
    for (const { group } of report.groups) {
      expect(body).toContain(`>${group}</h2>`);
    }
  });

  it('shows the quote, the reason and the fix for a finding', async () => {
    const data = await reportData();
    const { body } = render(ReportPage, { props: { data } });

    expect(body).toMatch(/class="quote[ "]/);
    expect(body).toMatch(/class="why[ "]/);
    expect(body).toMatch(/class="fix[ "]/);
  });

  it('says so when nothing was found', async () => {
    const data = await reportData('<html><body><h1>Edit your app in place</h1><p>Click an element. Change it. It lands in your code, with a diff you can read and undo.</p></body></html>');
    const { body } = render(ReportPage, { props: { data } });

    expect(body).toContain('No tells found');
  });

  it('explains a refusal and keeps the form', () => {
    const data: ReportData = { result: { outcome: Outcome.Refused, refusal: 'private-address' as never, message: 'That address points to a private network, so it cannot be checked.' }, target: 'http://127.0.0.1' };
    const { body } = render(ReportPage, { props: { data } });

    expect(body).toContain('that page could not be checked');
    expect(body).toContain('private network');
    expect(body).toContain('value="http://127.0.0.1"');
  });

  it('tells a limited visitor how long to wait', () => {
    const { body } = render(ReportPage, { props: { data: { result: { outcome: Outcome.Limited, retryAfterSec: 42 }, target: '' } as ReportData } });

    expect(body).toContain('42 seconds');
  });
});

describe('sharing', () => {
  it('puts the address in the share url and the score in the image url', () => {
    expect(reportPath('https://a.test/x?y=1')).toBe(`${SLOP_REPORT_PATH}?url=https%3A%2F%2Fa.test%2Fx%3Fy%3D1`);
    expect(ogImageUrl(73)).toBe('https://www.feega.app/tools/ai-slop-checker/og?score=73');
  });

  it('keeps report pages out of the index and out of crawling', async () => {
    expect(robotsFor(SLOP_REPORT_PATH)).toMatch(/^noindex/);
    expect(robotsFor(SLOP_PATH)).not.toContain('noindex');
    expect(await robots().text()).toContain(`Disallow: ${SLOP_REPORT_PATH}`);
  });
});

describe('the site around it', () => {
  it('is in the sitemap and in llms.txt', () => {
    expect(SITE_PATHS).toEqual(expect.arrayContaining([TOOLS_PATH, SLOP_PATH]));
    expect(sitemapXml('tools')).toContain(`https://www.feega.app${SLOP_PATH}`);
    expect(PAGE_TITLES[SLOP_PATH]).toBe(SLOP_META.title);
    expect(llmsTxt()).toContain(`https://www.feega.app${SLOP_PATH}`);
  });

  it('sits in the library menu and not as a separate header pill', () => {
    expect(LIBRARY_ITEMS.map((i) => i.href)).toContain(TOOLS_PATH);
    expect(inLibrary(SLOP_PATH)).toBe(true);
    expect(desktopNav.some((e) => 'href' in e && e.href === TOOLS_PATH)).toBe(false);
  });
});

describe('the pages are not slop themselves', () => {
  it.each([
    ['the index', () => render(IndexPage).body],
    ['the checker', () => render(SlopPage).body]
  ])('%s scores zero on its own rules', (_, html) => {
    const hits = analyze(html(), []);

    expect(hits.map((h) => `${h.id}: ${h.snippets[0]}`)).toEqual([]);
  });

  it('keeps the brand voice: no semicolons and no dashes as punctuation in copy', () => {
    const copy = [render(IndexPage).body, render(SlopPage).body].map((html) => buildPage(html).text).join(' ');

    expect(copy).not.toMatch(/;|—|\s[-–]\s/);
  });
});

describe('the families of tells grid', () => {
  const { body } = render(SlopPage);
  const MAX_TITLE = 28;

  it('shows six cards, each with a drawn example flagged for the checker', () => {
    expect(SLOP_FAMILIES).toHaveLength(6);
    expect(body.match(/<li class="card[^"]*" data-family=/g)).toHaveLength(6);
    expect(body.match(/data-slop-example/g)).toHaveLength(6);
  });

  it('keeps titles on one line and points each card at real rules', () => {
    const known = new Set(RULES.map((r) => r.id));

    for (const family of SLOP_FAMILIES) {
      expect(family.title.length, family.title).toBeLessThanOrEqual(MAX_TITLE);
      expect(family.rules.length).toBeGreaterThan(0);
      for (const id of family.rules) {
        expect(known.has(id), id).toBe(true);
      }
    }
  });

  it('links to the full list of rules', () => {
    expect(SLOP_ALL_RULES).toBe(`all ${SLOP_RULE_COUNT} rules`);
    expect(body).toContain('id="all-rules"');
    expect(body).toMatch(new RegExp(`<summary[^>]*>${SLOP_ALL_RULES}</summary>`));
  });

  it('draws the examples with markup only, no screenshots', () => {
    expect(body.slice(0, body.indexOf('then get the full design score'))).not.toMatch(/<img/);
  });
});

describe('the browser bundle', () => {
  it('imports no node module from what the pages and components pull in', () => {
    const files = ['index.ts', 'slop/outcome.ts', 'slop/rules.ts', 'slop/score.ts', 'slop/sources.ts', 'slop/detect-copy.ts', 'slop/detect-visual.ts', 'slop/detect-system.ts', 'slop/page.ts', 'slop/html.ts', 'slop/css.ts', 'Dial.svelte', 'SlopGrid.svelte', 'SampleCard.svelte', 'Findings.svelte', 'SlopForm.svelte', 'ToolShell.svelte'];

    for (const file of files) {
      expect(readFileSync(resolve(import.meta.dirname, file), 'utf8'), file).not.toMatch(/from 'node:/);
    }
  });
});

describe('the tools grid', () => {
  it('gives every tool its own dither scene, none used by the download or compare cards', () => {
    const scenes = TOOLS.map((tool) => tool.scene);
    const taken = [...DOWNLOAD_CARDS.map((card) => card.scene), ...COMPARE_CARDS.map((card) => card.backdrop)];

    expect(new Set(scenes).size).toBe(scenes.length);
    expect(scenes.filter((scene) => taken.includes(scene))).toEqual([]);
  });

  it.each([
    [1, 1],
    [2, 2],
    [3, 3],
    [5, 3]
  ])('%s tools use %s columns', (count, columns) => {
    expect(toolColumns(count)).toBe(columns);
  });

  it('renders the cards in as many columns as there are tools, each with a dither header', () => {
    const { body } = render(IndexPage);

    expect(body).toMatch(new RegExp(`--cols: ?${toolColumns(TOOLS.length)}`));
    expect(body.match(/<canvas/g)).toHaveLength(TOOLS.length);
  });
});
