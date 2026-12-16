import { describe, expect, it } from 'vitest';
import { pageFileOf, toAstro } from './astro-page';

describe('toAstro', () => {
  it('escapes braces in text so Astro does not read them as expressions', () => {
    expect(toAstro('<p>use {x} here</p>')).toBe('<p>use &#123;x&#125; here</p>');
  });

  it('leaves braces in scripts and styles alone and marks them inline', () => {
    const out = toAstro('<style>a{color:red}</style><script>const o={a:1}</script>');

    expect(out).toBe('<style is:inline>a{color:red}</style><script is:inline>const o={a:1}</script>');
  });

  it('drops a closing tag that has no opening tag', () => {
    expect(toAstro('<div>a</div></span>')).toBe('<div>a</div>');
  });

  it('keeps void elements balanced and drops preconnect hints', () => {
    expect(toAstro('<img src="a.png"><link rel="preconnect" href="x"><br>')).toBe('<img src="a.png"><br>');
  });

  it('keeps comments', () => {
    expect(toAstro('<!-- Created in Figma Sites --><p>a</p>')).toBe('<!-- Created in Figma Sites --><p>a</p>');
  });
});

describe('pageFileOf', () => {
  it('maps the home route to index and nested routes to folders', () => {
    expect(pageFileOf('/')).toBe('src/pages/index.astro');
    expect(pageFileOf('/about')).toBe('src/pages/about.astro');
    expect(pageFileOf('/work/one')).toBe('src/pages/work/one.astro');
  });
});
