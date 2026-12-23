import { describe, expect, it } from 'vitest';
import { panelHtml } from './panel-html';
import { tabTitle } from '../webview/tab-title';

const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: 'n' });

describe('the editor page', () => {
  it('declares the Feega icon, inline so no path can clash with the project', () => {
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,[^"]+">/);
    expect(html).not.toContain('/favicon.ico');
  });

  it('lets the page draw the icon under its own content policy', () => {
    expect(html).toMatch(/img-src [^;]*data:/);
  });
});

describe('the tab title', () => {
  it('names the project then Feega', () => {
    expect(tabTitle('anomalia-leads')).toBe('anomalia-leads - Feega');
  });

  it('is just Feega before a project is known', () => {
    expect(tabTitle('')).toBe('Feega');
  });
});
