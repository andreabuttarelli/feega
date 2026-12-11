import { describe, expect, it } from 'vitest';
import { LinkKind, flowLinksOf, flowRefsOf, linksOf } from './route-links';

describe('linksOf', () => {
  it.each([
    ['svelte href', '<a href="/alternatives/figma">Figma</a>', ['/alternatives/figma']],
    ['single quotes', "<a href='/for/react'>", ['/for/react']],
    ['jsx braces', '<Link href={"/blog/hello"}>', ['/blog/hello']],
    ['next link', '<Link href="/blog/hello">x</Link>', ['/blog/hello']],
    ['goto', "goto('/x/y')", ['/x/y']],
    ['router push', 'router.push(`/docs/intro`)', ['/docs/intro']],
    ['object key', "const link = { href: '/pricing/team' }", ['/pricing/team']],
    ['markdown', 'see [Figma](/alternatives/figma) now', ['/alternatives/figma']],
    ['template without expression', 'href={`/a/b`}', ['/a/b']],
    ['query and hash dropped', '<a href="/a/b?x=1#top">', ['/a/b']],
    ['trailing slash dropped', '<a href="/a/b/">', ['/a/b']]
  ])('%s', (_name, text, expected) => {
    expect(linksOf(text)).toEqual(expected);
  });

  it.each([
    ['template with expression', 'href={`/a/${slug}`}'],
    ['external', '<a href="https://x.com/a/b">'],
    ['protocol relative', '<a href="//x.com/a">'],
    ['asset', '<a href="/files/report.pdf">'],
    ['root only', '<a href="/">'],
    ['anchor', '<a href="#top">'],
    ['not a link attribute', 'const label = "/a/b"']
  ])('ignores %s', (_name, text) => {
    expect(linksOf(text)).toEqual([]);
  });

  it('keeps each path once', () => {
    expect(linksOf('<a href="/a/b"></a><a href="/a/b"></a>')).toEqual(['/a/b']);
  });
});

describe('flowLinksOf', () => {
  it('keeps the link to the home page', () => {
    expect(flowLinksOf('<a href="/">Home</a><a href="/pricing">Pricing</a>')).toEqual(['/', '/pricing']);
  });

  it('drops the same things linksOf drops', () => {
    expect(flowLinksOf('<a href="https://x.com/a">x</a><a href="/files/a.pdf">p</a><a href="#top">t</a>')).toEqual([]);
  });
});

describe('flowRefsOf', () => {
  it('gives the line of each link', () => {
    const text = '<nav>\n  <a href="/pricing">Pricing</a>\n</nav>\n<a href="/">Home</a>';

    expect(flowRefsOf(text)).toEqual([
      { to: '/pricing', line: 2, col: 6, kind: LinkKind.Attribute },
      { to: '/', line: 4, col: 4, kind: LinkKind.Attribute }
    ]);
  });

  it('keeps counting lines past a comment', () => {
    const text = '<!--\n a\n b -->\n<a href="/x">x</a>';

    expect(flowRefsOf(text)).toEqual([{ to: '/x', line: 4, col: 4, kind: LinkKind.Attribute }]);
  });

  it('tells a navigation call from a link element', () => {
    const text = "<a href=\"/a\">a</a>\n<script>goto('/b')</script>";

    expect(flowRefsOf(text).map((ref) => [ref.to, ref.kind])).toEqual([
      ['/a', LinkKind.Attribute],
      ['/b', LinkKind.Call]
    ]);
  });

  it('tells two links on one line apart by their column', () => {
    expect(flowRefsOf('<a href="/a">a</a> <a href="/b">b</a>').map((ref) => [ref.to, ref.col])).toEqual([['/a', 4], ['/b', 23]]);
  });

  it('skips a navigation whose path is not a literal string', () => {
    expect(flowRefsOf('goto(`/a/${id}`); push(path)')).toEqual([]);
  });

  it('marks a markdown link', () => {
    expect(flowRefsOf('see [pricing](/pricing)')).toEqual([{ to: '/pricing', line: 1, col: 13, kind: LinkKind.Markdown }]);
  });
});
