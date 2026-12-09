// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlOf, listHtmlOf, markdownOf, listMarkdownOf } from './inline';

const roundTrip = (md: string): string => {
  const el = document.createElement('div');
  el.innerHTML = htmlOf(md);

  return markdownOf(el);
};

describe('inline markdown', () => {
  it.each([
    ['plain text'],
    ['**bold** and *italic* and `code`'],
    ['a [link](https://x.dev/a?b=1) here'],
    ['![alt](/a.png) inline image'],
    ['line one\nline two'],
    ['1 < 2 & 3 > 2'],
    ['<Badge /> stays as text']
  ])('keeps %s', (md) => {
    expect(roundTrip(md)).toBe(md);
  });

  it('shows markup as html', () => {
    expect(htmlOf('**b** *i* `c` [l](u)')).toBe('<strong>b</strong> <em>i</em> <code>c</code> <a href="u">l</a>');
  });

  it('escapes raw html so it is shown, not run', () => {
    expect(htmlOf('<script>x</script>')).toBe('&lt;script&gt;x&lt;/script&gt;');
  });

  it('reads what the browser writes after formatting', () => {
    const el = document.createElement('div');
    el.innerHTML = 'Hi <b>there</b> <i>you</i><div>next line</div>';

    expect(markdownOf(el)).toBe('Hi **there** *you*\nnext line');
  });
});

describe('lists', () => {
  it('round-trips a nested list', () => {
    const md = '- one\n- two\n  - nested\n- three';
    const el = document.createElement('div');
    el.innerHTML = listHtmlOf(md);

    expect(listMarkdownOf(el)).toBe(md);
  });

  it('keeps ordered markers', () => {
    const md = '1. first\n2. second';
    const el = document.createElement('div');
    el.innerHTML = listHtmlOf(md);

    expect(listMarkdownOf(el)).toBe(md);
  });
});
