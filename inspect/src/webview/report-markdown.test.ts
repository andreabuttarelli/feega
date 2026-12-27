import { describe, expect, it } from 'vitest';
import { reportText } from './report-markdown';

const BASE = 'http://localhost:5173';

describe('markdown of a report card', () => {
  it('turns a link to a page of the site into a link that opens it in its tab', () => {
    expect(reportText('See [pricing](/pricing) and [a post](/blog/hello-world).', null)).toBe('See [pricing](feega:page/pricing) and [a post](feega:page/blog/hello-world).');
  });

  it('leaves links to the web, and links that already say where, alone', () => {
    const text = '[docs](https://example.com/a) and [leads](feega:view/leads) and [mail](mailto:a@b.c)';

    expect(reportText(text, null)).toBe(text);
  });

  it('shows a picture of the project from the running site', () => {
    expect(reportText('![hero](/images/hero.png)', BASE)).toBe(`![hero](${BASE}/images/hero.png)`);
    expect(reportText('![hero](images/hero.png)', BASE)).toBe(`![hero](${BASE}/images/hero.png)`);
    expect(reportText('![hero](public/images/hero.png)', BASE)).toBe(`![hero](${BASE}/images/hero.png)`);
  });

  it('does not take a picture for a page link', () => {
    expect(reportText('![x](/a.png) [x](/a)', BASE)).toBe(`![x](${BASE}/a.png) [x](feega:page/a)`);
  });

  it('keeps a web picture and has nothing to say without a running site', () => {
    expect(reportText('![x](https://cdn.test/a.png)', BASE)).toBe('![x](https://cdn.test/a.png)');
    expect(reportText('![x](/a.png)', null)).toBe('![x](/a.png)');
  });

  it('does not touch code', () => {
    const text = '```\n[x](/a)\n```\n`[y](/b)`';

    expect(reportText(text, BASE)).toBe(text);
  });
});
