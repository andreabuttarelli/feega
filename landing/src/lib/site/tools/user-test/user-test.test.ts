import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import IndexPage from '../../../../routes/tools/+page.svelte';
import UserTestPage from '../../../../routes/tools/ai-user-test/+page.svelte';
import { PAGE_TITLES, llmsTxt } from '../../llms';
import { SITE_PATHS } from '../../paths';
import { redirect } from '../../redirect-rules';
import { sitemapXml } from '../../sitemap';
import { robotsFor } from '../../seo';
import { GET as robots } from '../../../../routes/robots.txt/+server';
import { TOOLS, TOOLS_PATH } from '../index';
import { analyze } from '../slop/check';
import { USER_TEST_APP_JSON_LD, USER_TEST_CLAUDE_URL, USER_TEST_FAQ, USER_TEST_META, USER_TEST_PATH, PlaceStatus, USER_TEST_PLACES, USER_TEST_PROMPT, USER_TEST_SKILL } from './index';
import * as userTest from './index';
import { ASK_PROMPT, ASSISTANTS, askUrl } from '../../ask-ai/assistants';
import { CURSORS } from './cursors';
import { copyText } from './copy';
import { Device, USER_TEST_PERSONAS } from './personas';

const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the ai user test page', () => {
  const { body, head } = render(UserTestPage);

  it('lives under the free tools', () => {
    expect(USER_TEST_PATH).toBe(`${TOOLS_PATH}/ai-user-test`);
  });

  it('is the second card of the tools index', () => {
    expect(TOOLS[1].path).toBe(USER_TEST_PATH);
    expect(render(IndexPage).body).toContain(`href="${USER_TEST_PATH}"`);
  });

  it('shows the swarm video with its poster inside the pixel box', () => {
    expect(body).toContain('src="/video/swarm-test.mp4"');
    expect(body).toContain('poster="/video/swarm-test-poster.webp"');
    expect(body).toMatch(/class="box[ "]/);
  });

  it('shows the shared assistants as links with the encoded prompt filled in', () => {
    for (const a of ASSISTANTS) {
      const href = askUrl(a, USER_TEST_PROMPT);

      expect(href).toContain(encodeURIComponent(USER_TEST_PROMPT));
      expect(body).toContain(`aria-label="open in ${a.name}"`);
      expect(body).toContain(`href="${href.replace(/&/g, '&amp;')}"`);
    }
    expect(body).toMatch(/target="_blank"[^>]*rel="noopener noreferrer"/);
  });

  it('keeps the ask widget prompt for the home', () => {
    expect(askUrl(ASSISTANTS[0])).toContain(encodeURIComponent(ASK_PROMPT));
  });

  it('has a text button to copy the prompt and no fake field', () => {
    expect(body).toContain('copy the prompt');
    expect(body).not.toMatch(/class="field[ "]/);
  });

  it('asks the agent for the feega-test skill by its exact name', () => {
    expect(USER_TEST_SKILL).toBe('feega-test');
    expect(USER_TEST_PROMPT).toContain('feega-test skill');
    expect(USER_TEST_PROMPT).toContain('npx feega');
  });

  it('pre-fills the claude.ai/code/new link with the whole prompt', () => {
    const url = new URL(USER_TEST_CLAUDE_URL);

    expect(url.origin + url.pathname).toBe('https://claude.ai/code/new');
    expect(url.searchParams.get('q')).toBe(USER_TEST_PROMPT);
  });

  it('does not claim the claude on the web run works', () => {
    expect(USER_TEST_PLACES.find((p) => p.title.includes('phone'))?.status).toBe(PlaceStatus.Soon);
  });

  it('does not say Feega Cloud is invite only: it is open to everyone', () => {
    const cloud = USER_TEST_PLACES.find((p) => p.title.includes('cloud'));

    expect(cloud?.status).toBe(PlaceStatus.Works);
    expect(cloud?.note).not.toMatch(/invite/i);
  });

  it('fits the title and description limits', () => {
    expect(USER_TEST_META.title.length).toBeLessThanOrEqual(60);
    expect(USER_TEST_META.description.length).toBeLessThanOrEqual(160);
    expect(head).toContain(`<title>${USER_TEST_META.title}</title>`);
  });

  it('describes a WebApplication and a FAQPage in JSON-LD', () => {
    const blocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

    expect(blocks.map((b) => b['@type'])).toEqual(['WebApplication', 'FAQPage']);
    expect(blocks[0].url).toBe(`https://www.feega.app${USER_TEST_PATH}`);
    expect(USER_TEST_APP_JSON_LD.isAccessibleForFree).toBe(true);
    expect(blocks[1].mainEntity).toHaveLength(USER_TEST_FAQ.length);
  });

  it('scores zero on the slop rules', () => {
    expect(analyze(body, []).map((h) => `${h.id}: ${h.snippets[0]}`)).toEqual([]);
  });

  it('keeps the brand voice: no semicolons and no dashes as punctuation', () => {
    expect(text(body) + JSON.stringify(userTest)).not.toMatch(/;|—|\s[-–]\s/);
  });

  it('keeps only orange and electric blue as brand colours', () => {
    expect(body).not.toMatch(/#(?:8b5cf6|6366f1|a855f7|7c3aed)/i);
  });
});

describe('the site around the ai user test', () => {
  it('is in the sitemap tools group and in llms.txt', () => {
    expect(SITE_PATHS).toContain(USER_TEST_PATH);
    expect(sitemapXml('tools')).toContain(`https://www.feega.app${USER_TEST_PATH}`);
    expect(PAGE_TITLES[USER_TEST_PATH]).toBe(USER_TEST_META.title);
    expect(llmsTxt()).toContain(`https://www.feega.app${USER_TEST_PATH}`);
  });

  it('is indexable and not disallowed in robots.txt', async () => {
    expect(robotsFor(USER_TEST_PATH)).not.toContain('noindex');
    expect(await robots().text()).not.toContain(`Disallow: ${USER_TEST_PATH}`);
  });

  it('keeps the old /test out of every sitemap', () => {
    expect(SITE_PATHS).not.toContain('/test');
    expect(sitemapXml('tools')).not.toContain('/test<');
    expect(sitemapXml('pages')).not.toContain('https://www.feega.app/test<');
  });

  it('redirects the old /test page permanently', () => {
    expect(redirect('/test')).toEqual({ to: USER_TEST_PATH, status: 301 });
  });
});

describe('the ai users grid', () => {
  const { body } = render(UserTestPage);

  it('has 4 to 6 personas, each with every metric', () => {
    expect(USER_TEST_PERSONAS.length).toBeGreaterThanOrEqual(4);
    expect(USER_TEST_PERSONAS.length).toBeLessThanOrEqual(6);
    for (const p of USER_TEST_PERSONAS) {
      expect(p.name).toBeTruthy();
      expect(Object.values(Device)).toContain(p.device);
      expect(p.goal).toBeTruthy();
      expect(p.result).toBeTruthy();
      expect(p.mood).toBeGreaterThanOrEqual(0);
      expect(p.mood).toBeLessThanOrEqual(100);
      expect(p.patience).toBeGreaterThanOrEqual(0);
      expect(p.patience).toBeLessThanOrEqual(100);
      expect(p.seconds).toBeGreaterThan(0);
      expect(p.clicks).toBeGreaterThan(0);
      expect(p.pages).toBeGreaterThan(0);
      expect(p.confidence).toBeGreaterThanOrEqual(0);
      expect(p.confidence).toBeLessThanOrEqual(100);
      expect(typeof p.wouldBuy).toBe('boolean');
      expect(p.moodTrail.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('varies the values and the verdicts so it reads as a sample', () => {
    expect(new Set(USER_TEST_PERSONAS.map((p) => p.wouldBuy)).size).toBe(2);
    expect(new Set(USER_TEST_PERSONAS.map((p) => p.device)).size).toBe(2);
    expect(new Set(USER_TEST_PERSONAS.map((p) => p.seconds)).size).toBe(USER_TEST_PERSONAS.length);
  });

  it('renders one card per persona with its name, goal and result', () => {
    expect((body.match(/class="persona[ "]/g) ?? []).length).toBe(USER_TEST_PERSONAS.length);
    for (const p of USER_TEST_PERSONAS) {
      expect(body).toContain(p.name);
      expect(body).toContain(p.goal);
      expect(body).toContain(p.result);
    }
  });

  it('labels the grid as an example with sample data', () => {
    expect(body).toContain('example report');
    expect(body).toContain('sample data');
  });

  it('puts the cursors in the hero box without blocking clicks', () => {
    expect(body).toMatch(/class="cursors[ "]/);
    for (const c of CURSORS) {
      expect(body).toContain(c.name);
    }
  });
});

describe('copying the prompt', () => {
  it('writes the whole prompt to the clipboard', async () => {
    const written: string[] = [];

    await copyText({ writeText: async (t: string) => void written.push(t) }, USER_TEST_PROMPT);

    expect(written).toEqual([USER_TEST_PROMPT]);
  });

  it('reports a missing clipboard as not copied', async () => {
    expect(await copyText(undefined, USER_TEST_PROMPT)).toBe(false);
    expect(await copyText({ writeText: async () => Promise.reject(new Error('denied')) }, USER_TEST_PROMPT)).toBe(false);
  });
});
