import { describe, expect, it } from 'vitest';
import { pageTitle } from '../llms';
import { SITE_PATHS } from '../paths';
import { expectBrandVoice, expectDocsPage, expectFloaters, expectMeta, expectQuestions, expectSourced } from '../surface/check';
import * as connectors from './index';
import { BRING_IN, CONNECTORS, CONNECTORS_FAQ, CONNECTORS_META, CONNECTORS_PATH, CONNECTOR_FLOATERS, CONNECTOR_TOOLS } from './index';

const CATALOG = 'src/lib/server/composio/composio-toolkits.ts';

describe('connectors page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(CONNECTORS_PATH);
    expect(pageTitle(CONNECTORS_PATH)).toBe(CONNECTORS_META.title);
  });

  it('fits the title and description limits', () => {
    expectMeta(CONNECTORS_META);
  });

  it('keeps the brand voice', () => {
    expectBrandVoice(connectors);
  });

  it('asks its questions as questions', () => {
    expectQuestions(CONNECTORS_FAQ);
  });

  it('shows only apps the connect dialog recommends', () => {
    expectSourced(CONNECTORS.map((app) => ({ source: CATALOG, needle: `'${app.slug}'` })));
  });

  it('names only the tools that run a connected app', () => {
    expectSourced(CONNECTOR_TOOLS.map((tool) => ({ source: 'npx/src/mcp/app-tools.ts', needle: tool })));
  });

  it('links every import to a docs page that exists', () => {
    for (const item of BRING_IN) {
      expectDocsPage(item.doc);
    }
  });

  it('floats every connector icon once, inside the hero field', () => {
    expectFloaters(CONNECTOR_FLOATERS);
    expect(CONNECTOR_FLOATERS.map((item) => item.name).sort()).toEqual(CONNECTORS.map((app) => app.name).sort());
  });
});
