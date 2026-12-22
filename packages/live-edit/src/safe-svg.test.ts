import { describe, expect, it } from 'vitest';
import { safeSvg } from './safe-svg';

const HONEST = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" class="icon"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f00" /></linearGradient></defs><g clip-path="url(#c)"><path d="M1 2L3 4Z" fill="url(#g)" stroke-width="2" /><use href="#g" /><text x="1">Hi</text></g></svg>';

describe('an SVG from a file or a site', () => {
  it('keeps an honest icon as it is', () => {
    expect(safeSvg(HONEST)).toBe(HONEST.replace(' fill="none" class="icon"', ' fill="none" class="icon"'));
  });

  it.each([
    ['a script element', '<svg><script>alert(1)</script><path d="M0 0" /></svg>', '<svg><path d="M0 0" /></svg>'],
    ['an event handler', '<svg><path onclick="x()" onload=x d="M0 0" /></svg>', '<svg><path d="M0 0" /></svg>'],
    ['foreignObject', '<svg><foreignObject><div onclick="x()"><script>x</script></div></foreignObject><g /></svg>', '<svg><g /></svg>'],
    ['a javascript link', '<svg><use href="javascript:alert(1)" /><use xlink:href=" JaVaScript:x" /></svg>', '<svg><use /><use /></svg>'],
    ['an entity-hidden link', '<svg><use href="&#106;avascript:x" /></svg>', '<svg><use /></svg>'],
    ['an outside link', '<svg><use href="https://x.test/a.svg#a" /></svg>', '<svg><use /></svg>'],
    ['a style with url()', '<svg><rect style="fill:url(https://x.test/a)" width="1" /></svg>', '<svg><rect width="1" /></svg>'],
    ['a style element', '<svg><style>@import url(x);</style><g /></svg>', '<svg><g /></svg>'],
    ['an animate that sets href', '<svg><a><animate attributeName="href" values="javascript:x" /></a></svg>', '<svg></svg>'],
    ['a comment and CDATA', '<svg><!-- --><![CDATA[<script>x</script>]]><g /></svg>', '<svg><g /></svg>'],
    ['a quote that closes the attribute', '<svg><path d="M0 0&quot; onload=&quot;x" /></svg>', '<svg><path d="M0 0&quot; onload=&quot;x" /></svg>']
  ])('drops %s', (_, input, expected) => {
    expect(safeSvg(input)).toBe(expected);
  });

  it('writes no brace, backtick or tag from a value or from text', () => {
    const out = safeSvg('<svg><text data-x="a{b}`c" y="1">{alert(1)}`${x}`</text></svg>');

    expect(out).not.toMatch(/[{}`]/);
    expect(out).toBe('<svg><text data-x="a&#123;b&#125;&#96;c" y="1">&#123;alert(1)&#125;&#96;$&#123;x&#125;&#96;</text></svg>');
  });
});
