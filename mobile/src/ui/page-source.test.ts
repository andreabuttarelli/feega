import { describe, expect, it } from 'vitest';
import { pageSourceOf } from './page-source';

describe('pageSourceOf', () => {
  it('loads a data page as html, because iOS web views reject a data uri', () => {
    const html = '<h1>Pricing 100%</h1>';
    const url = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

    expect(pageSourceOf(url)).toEqual({ html });
  });

  it('loads a web page by uri', () => {
    expect(pageSourceOf('https://example.com/pricing')).toEqual({ uri: 'https://example.com/pricing' });
  });
});
