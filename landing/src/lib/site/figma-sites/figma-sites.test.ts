import { describe, expect, it } from 'vitest';
import { FIGMA_SITES_FAQ, FIGMA_SITES_META, FIGMA_SITES_PATH } from './index';
import { SITE_PATHS } from '../paths';
import { pageTitle } from '../llms';
import * as figmaSites from './index';

const copy = JSON.stringify(figmaSites);

describe('figma sites page', () => {
  it('is in the sitemap and named for llms.txt', () => {
    expect(SITE_PATHS).toContain(FIGMA_SITES_PATH);
    expect(pageTitle(FIGMA_SITES_PATH)).toBe(FIGMA_SITES_META.title);
  });

  it('fits the title and description limits', () => {
    expect(FIGMA_SITES_META.title.length).toBeLessThanOrEqual(60);
    expect(FIGMA_SITES_META.description.length).toBeLessThanOrEqual(160);
  });

  it('keeps the brand voice: no semicolons, no dash used as punctuation', () => {
    expect(copy).not.toMatch(/;|\s[-–—]\s|—/);
  });

  it('asks its questions as questions', () => {
    for (const item of FIGMA_SITES_FAQ) {
      expect(item.q.endsWith('?')).toBe(true);
    }
  });
});
