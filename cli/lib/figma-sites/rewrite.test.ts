import { describe, expect, it } from 'vitest';
import { localPathOf, rewriteText } from './rewrite';

const ORIGIN = 'https://site.figma.site';

describe('localPathOf', () => {
  it('keeps the path of a same-origin file', () => {
    expect(localPathOf(ORIGIN, `${ORIGIN}/_assets/v11/a.png`, '')).toBe('/_assets/v11/a.png');
  });

  it('puts another host under /_ext and tells apart two queries of one file', () => {
    const one = localPathOf(ORIGIN, 'https://cdn.example.com/lib/x.js?v=1', '');
    const two = localPathOf(ORIGIN, 'https://cdn.example.com/lib/x.js?v=2', '');

    expect(one).toMatch(/^\/_ext\/cdn\.example\.com\/lib\/x-[0-9a-f]{6}\.js$/);
    expect(two).not.toBe(one);
  });

  it('names an extensionless external file after its content type', () => {
    expect(localPathOf(ORIGIN, 'https://fonts.googleapis.com/css2?family=Inter', 'text/css; charset=utf-8')).toMatch(/^\/_ext\/fonts\.googleapis\.com\/css2-[0-9a-f]{6}\.css$/);
  });
});

describe('rewriteText', () => {
  const urls = [`${ORIGIN}/_assets/a.png`, 'https://cdn.example.com/lib/x.js'];
  const local = (abs: string) => (abs.startsWith(ORIGIN) ? '/_assets/a.png' : '/_ext/cdn.example.com/lib/x.js');

  it('rewrites plain, slash-escaped and protocol-relative urls', () => {
    const text = `<img src="${urls[0]}"> {"u":"https:\\/\\/cdn.example.com\\/lib\\/x.js"} <script src="//cdn.example.com/lib/x.js">`;

    const out = rewriteText(text, urls, ORIGIN, local);

    expect(out).toBe('<img src="/_assets/a.png"> {"u":"/_ext/cdn.example.com/lib/x.js"} <script src="/_ext/cdn.example.com/lib/x.js">');
  });

  it('keeps a url passed to new URL valid without a base', () => {
    const abs = 'https://framerusercontent.com/images/x.jpg';
    const out = rewriteText(`new URL("${abs}")`, [abs], ORIGIN, () => '/_ext/framerusercontent.com/images/x.jpg');

    expect(out).toBe('new URL("/_ext/framerusercontent.com/images/x.jpg",location.origin)');
  });

  it('rewrites a url whose ampersands are escaped in markup', () => {
    const abs = 'https://cdn.example.com/f.css?a=1&b=2';

    expect(rewriteText('<link href="https://cdn.example.com/f.css?a=1&amp;b=2">', [abs], ORIGIN, () => '/_ext/f.css')).toBe('<link href="/_ext/f.css">');
  });

  it('turns the site origin into a root-relative link', () => {
    expect(rewriteText(`<a href="${ORIGIN}/about">`, [], ORIGIN, local)).toBe('<a href="/about">');
  });

  it('strips integrity so a rewritten file still loads', () => {
    expect(rewriteText('<script src="/a.js" integrity="sha384-abc" crossorigin>', [], ORIGIN, local)).toBe('<script src="/a.js" crossorigin>');
  });
});
